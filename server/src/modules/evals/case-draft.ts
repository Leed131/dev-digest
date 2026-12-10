/**
 * Eval Pipeline — build a case DRAFT from a judged finding (Domain, pure).
 * Nothing is persisted here: the user previews / edits the draft first.
 *
 *  - accepted finding  → one `must_find` expectation, status `active`
 *  - dismissed finding → one `must_not_flag` expectation, status `draft`
 *    (the user must confirm it before it joins runs)
 */
import { sliceDiff } from '@devdigest/reviewer-core';
import {
  EVAL_CASE_MAX_DIFF_BYTES,
  FindingCategory,
  Severity,
  type EvalCaseSource,
  type EvalCaseUpsert,
  type UnifiedDiff,
} from '@devdigest/shared';
import { ValidationError } from '../../platform/errors.js';
import { normalizePath } from './scoring.js';

export interface DraftFinding {
  id: string;
  file: string;
  startLine: number;
  endLine: number;
  severity: string;
  category: string;
  title: string;
  acceptedAt: Date | null;
  dismissedAt: Date | null;
}

/** "Hardcoded Stripe secret key!" → "hardcoded-stripe-secret-key" (≤ 60 chars). */
export function slugify(title: string): string {
  const s = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return s || 'eval-case';
}

/** The state that decides the expectation kind; dismissal wins if both are set. */
export function findingState(f: DraftFinding): 'accepted' | 'dismissed' | null {
  if (f.dismissedAt) return 'dismissed';
  if (f.acceptedAt) return 'accepted';
  return null;
}

export function buildCaseDraft(
  finding: DraftFinding,
  diff: UnifiedDiff,
  source: Omit<EvalCaseSource, 'finding_state' | 'finding_id'>,
): { case: EvalCaseUpsert; source: EvalCaseSource } {
  const state = findingState(finding);
  if (!state) {
    throw new ValidationError('Accept or dismiss the finding before turning it into an eval case');
  }
  const file = normalizePath(finding.file);
  const inDiff = diff.files.find((f) => normalizePath(f.path) === file);
  if (!inDiff) {
    throw new ValidationError(`File '${finding.file}' is no longer in the PR diff`);
  }
  const slice = sliceDiff(diff, inDiff.path);
  if (Buffer.byteLength(slice, 'utf8') > EVAL_CASE_MAX_DIFF_BYTES) {
    throw new ValidationError('The file diff is too large for an eval case (max 200 KB)');
  }
  const start = Math.max(1, finding.startLine);
  const end = Math.max(start, finding.endLine);
  return {
    case: {
      name: slugify(finding.title),
      input_diff: slice,
      status: state === 'accepted' ? 'active' : 'draft',
      source_finding_id: finding.id,
      notes: null,
      expectations: [
        {
          kind: state === 'accepted' ? 'must_find' : 'must_not_flag',
          file: inDiff.path,
          start_line: start,
          end_line: end,
          severity: Severity.safeParse(finding.severity).data ?? null,
          category: FindingCategory.safeParse(finding.category).data ?? null,
          title: finding.title,
        },
      ],
    },
    source: { ...source, finding_id: finding.id, finding_state: state },
  };
}
