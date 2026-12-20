import { CiResultArtifact, type WorkflowRunMeta } from '@devdigest/shared';
import { MAX_RESULT_BYTES, RESULT_FILE } from './constants.js';
import { slugify } from './helpers.js';
import { readZipEntry, ZipError } from './zip.js';

/**
 * Pure ingest checks for the pulled `devdigest-result` artifact (AC-34, AC-38,
 * AC-41). Rejection reasons are stable strings shown to the user; the rejected
 * artifact content is never returned to callers.
 */

export const REASON_NO_ARTIFACT = 'no result artifact';
export const REASON_TOO_LARGE = 'artifact rejected: too large';
export const REASON_DOWNLOAD_FAILED = 'artifact rejected: download failed';

export type ExtractResult = { ok: true; json: unknown } | { ok: false; reason: string };

/** Unzip + JSON.parse `devdigest-result.json`, enforcing the 64 KB cap before parsing. */
export function extractResultJson(zip: Uint8Array): ExtractResult {
  let bytes: Uint8Array;
  try {
    bytes = readZipEntry(zip, RESULT_FILE, MAX_RESULT_BYTES);
  } catch (err) {
    if (err instanceof ZipError) {
      if (err.reason === 'too_large') return { ok: false, reason: REASON_TOO_LARGE };
      if (err.reason === 'missing') return { ok: false, reason: REASON_NO_ARTIFACT };
    }
    return { ok: false, reason: 'artifact rejected: archive' };
  }
  try {
    return { ok: true, json: JSON.parse(Buffer.from(bytes).toString('utf8')) };
  } catch {
    return { ok: false, reason: 'artifact rejected: json' };
  }
}

/** Fields the runner always emits now; required by ingest even though optional in the schema. */
const REQUIRED_FIELDS = [
  'repository_id',
  'commit_sha',
  'verdict',
  'blockers',
  'gate_triggered',
  'pr_number',
] as const;

export interface VerifiedArtifact extends CiResultArtifact {
  repository_id: number;
  commit_sha: string;
  verdict: NonNullable<CiResultArtifact['verdict']>;
  blockers: number;
  gate_triggered: boolean;
  pr_number: number;
}

export type CheckResult = { ok: true; data: VerifiedArtifact } | { ok: false; reason: string };

/**
 * Schema → required fields → repository_id → commit_sha → agent slug → pr_number,
 * each matched against GitHub's own run metadata / the installation.
 */
export function checkArtifact(
  parsed: unknown,
  run: Pick<WorkflowRunMeta, 'repository_id' | 'head_sha' | 'pr_number'>,
  install: { agentSlug: string },
): CheckResult {
  const result = CiResultArtifact.safeParse(parsed);
  if (!result.success) return { ok: false, reason: 'artifact rejected: schema' };
  const data = result.data;
  for (const field of REQUIRED_FIELDS) {
    if (data[field] === undefined || data[field] === null) {
      return { ok: false, reason: `artifact rejected: ${field}` };
    }
  }
  if (data.repository_id !== run.repository_id) {
    return { ok: false, reason: 'artifact rejected: repository_id' };
  }
  if (data.commit_sha !== run.head_sha) return { ok: false, reason: 'artifact rejected: commit_sha' };
  if (slugify(data.agent) !== install.agentSlug) return { ok: false, reason: 'artifact rejected: agent' };
  if (run.pr_number === null || data.pr_number !== run.pr_number) {
    return { ok: false, reason: 'artifact rejected: pr_number' };
  }
  return { ok: true, data: data as VerifiedArtifact };
}
