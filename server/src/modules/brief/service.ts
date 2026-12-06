import type { Intent, PrBriefRecord, PrBriefStored, BlastRadius } from '@devdigest/shared';
import { PrBriefStored as PrBriefStoredSchema } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { AppError, ExternalServiceError, NotFoundError, ValidationError } from '../../platform/errors.js';
import { renderPrompt } from '../../platform/prompts.js';
import { resolveFeatureModel } from '../settings/feature-models.js';
import { BriefRepository } from './repository.js';
import { BriefLlmOutput } from './llm-schema.js';
import {
  allowedPaths,
  assembleBriefInput,
  buildMissing,
  groundBrief,
  parseStored,
  toRecord,
  type BriefFileStat,
} from './helpers.js';
import {
  BRIEF_MAX_OUTPUT_TOKENS,
  BRIEF_PROMPT,
  BRIEF_SCHEMA_NAME,
  BRIEF_VERSION,
  LLM_TIMEOUT_MS,
} from './constants.js';

/** Pino-compatible logger subset; only metadata (counts, ids, reasons) is ever logged. */
export interface BriefLog {
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
}
const NOOP_LOG: BriefLog = { info: () => undefined, warn: () => undefined };

/** Machine-readable reason for a failed LLM call; never carries provider text. */
function llmFailureReason(err: unknown): string {
  const name = (err as Error)?.name ?? '';
  const msg = (err as Error)?.message ?? '';
  if (/timeout|timed out|abort/i.test(`${name} ${msg}`)) return 'llm_timeout';
  if (/zod|schema|json|parse/i.test(`${name} ${msg}`)) return 'llm_invalid_output';
  return 'llm_error';
}

/** Reject after `ms` so a hung adapter can never hold the request past the bound. */
function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout: LLM call exceeded the deadline')), ms);
  });
  return Promise.race([p, deadline]).finally(() => clearTimeout(timer));
}

/**
 * PR brief use cases. All facts (PR row, stored intent, blast, smart-diff stats,
 * project docs) are read WITHOUT a model call; exactly ONE structured LLM call
 * writes summary, risks and review focus, which code then grounds against the
 * PR's files. A failed generation stores nothing (the previous brief stays).
 */
export class BriefService {
  private repo: BriefRepository;
  /** AC-25: concurrent generations for one PR share a single run (single API process). */
  private inflight = new Map<string, Promise<PrBriefRecord>>();

  constructor(
    private container: Container,
    private log: BriefLog = NOOP_LOG,
  ) {
    this.repo = new BriefRepository(container.db);
  }

  /** Stored brief (or null). Never calls the LLM (AC-2). */
  async get(workspaceId: string, prId: string): Promise<PrBriefRecord | null> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const stored = parseStored(await this.repo.getJson(workspaceId, prId));
    return stored ? toRecord(stored, prId, pull.headSha) : null;
  }

  /** Generate (or regenerate) the brief; coalesced per PR (AC-25). */
  async generate(workspaceId: string, prId: string): Promise<PrBriefRecord> {
    // Register the in-flight promise synchronously (before any await) so a
    // second request arriving while the first still loads the PR joins it.
    const key = `${workspaceId}:${prId}`;
    const running = this.inflight.get(key);
    if (running) return running;
    const run = this.run(workspaceId, prId).finally(() => this.inflight.delete(key));
    this.inflight.set(key, run);
    return run;
  }

  private async run(workspaceId: string, prId: string): Promise<PrBriefRecord> {
    const c = this.container;
    // Workspace-scoped lookup first: an unknown / foreign PR is 404 before any other work (AC-40).
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const repoRow = await this.repo.getRepo(workspaceId, pull.repoId);
    if (!repoRow) throw new NotFoundError('Pull request not found');
    // The head is read once, here: that is the head the brief is stored for (AC-22/23).
    const headSha = pull.headSha;

    const files = await this.loadFiles(workspaceId, prId);
    if (files.length === 0) {
      throw new ValidationError('Pull request has no changed files', { reason: 'no_changed_files' });
    }

    // Stored intent only; never `intent.detect` (AC-13).
    // No stored intent is `not_detected`; a lookup failure is `unavailable` (not hidden as "none").
    let intentRec: Awaited<ReturnType<typeof c.intent.get>> | null = null;
    let intentReason: string = 'not_detected';
    try {
      intentRec = await c.intent.get(workspaceId, prId);
    } catch (err) {
      intentReason = 'unavailable';
      this.log.warn({ prId, err: err instanceof Error ? err.message : String(err) }, 'pr brief: stored intent unavailable');
    }
    const intent: Intent | null = intentRec
      ? { intent: intentRec.summary, in_scope: intentRec.in_scope, out_of_scope: intentRec.out_of_scope }
      : null;
    // The linked-issue text is not persisted anywhere (pr_intent keeps only source refs and
    // sizes), so it is skipped: the intent summary already condenses it.

    const { blast, blastReason } = await this.loadBlast(workspaceId, prId);

    const { docs, attachedPaths } = await this.loadSpecs(workspaceId, prId, repoRow, pull.base);
    const missing = buildMissing({ intent: intent !== null, intentReason, blastReason, specs: { attachedPaths, docs: docs.length } });

    const choice = await resolveFeatureModel(c, workspaceId, 'risk_brief');
    const system = await renderPrompt(BRIEF_PROMPT, {});
    const input = assembleBriefInput(
      { title: pull.title, body: pull.body, repoFullName: repoRow.fullName, baseBranch: pull.base, files, intent, blast, specs: docs },
      system,
      (s) => c.tokenizer.count(s),
    );

    const ctx = { prId, model: choice.model, inputTokens: input.inputTokens, trimmed: input.trimmed };
    let res;
    try {
      const llm = await c.llm(choice.provider);
      res = await withDeadline(
        llm.completeStructured({
          model: choice.model,
          schema: BriefLlmOutput,
          schemaName: BRIEF_SCHEMA_NAME,
          messages: [
            { role: 'system', content: input.system },
            { role: 'user', content: input.user },
          ],
          temperature: 0.2,
          maxTokens: BRIEF_MAX_OUTPUT_TOKENS,
          timeoutMs: LLM_TIMEOUT_MS,
          // AC-14: exactly one HTTP request: no schema re-prompt and no transport retry.
          maxRetries: 0,
          transportRetries: 0,
        }),
        LLM_TIMEOUT_MS + 1000,
      );
    } catch (err) {
      const reason = llmFailureReason(err);
      this.logLine({ ...ctx, status: 'failed', reason, tokensIn: 0, tokensOut: 0, costUsd: null, dropped: 0 });
      // A missing API key etc. is a configuration problem, not a provider failure.
      if (err instanceof AppError && !(err instanceof ExternalServiceError)) throw err;
      throw new ExternalServiceError('The brief could not be generated', { reason, model: choice.model });
    }

    const grounded = groundBrief(res.data, allowedPaths(files.map((f) => f.path), blast), files.map((f) => f.path));
    const stored: PrBriefStored = {
      version: BRIEF_VERSION,
      summary: res.data.summary.trim(),
      risks: grounded.risks,
      review_focus: grounded.review_focus,
      intent,
      blast,
      missing,
      head_sha: headSha,
      generated_at: new Date().toISOString(),
      model: res.model || choice.model,
      provider: choice.provider,
      tokens_in: res.tokensIn,
      tokens_out: res.tokensOut,
      cost_usd: res.costUsd,
      input_tokens: input.inputTokens,
    };
    // An empty summary (or any other contract violation) is an invalid model output: store nothing.
    if (!PrBriefStoredSchema.safeParse(stored).success) {
      this.logLine({ ...ctx, status: 'failed', reason: 'llm_invalid_output', tokensIn: res.tokensIn, tokensOut: res.tokensOut, costUsd: res.costUsd, dropped: grounded.droppedRefs });
      throw new ExternalServiceError('The brief could not be generated', { reason: 'llm_invalid_output', model: choice.model });
    }

    await this.repo.upsert(workspaceId, prId, stored);
    this.logLine({ ...ctx, model: stored.model, status: 'ok', reason: null, tokensIn: res.tokensIn, tokensOut: res.tokensOut, costUsd: res.costUsd, dropped: grounded.droppedRefs });
    return toRecord(stored, prId, headSha);
  }

  /** AC-12/22: one ops line per generation; metadata only, never PR or model text. */
  private logLine(v: {
    prId: string;
    model: string;
    status: 'ok' | 'failed';
    reason: string | null;
    tokensIn: number;
    tokensOut: number;
    costUsd: number | null;
    inputTokens: number;
    trimmed: string[];
    dropped: number;
  }): void {
    this.log.info(
      `pr_brief.generate pr=${v.prId} status=${v.status}${v.reason ? ` reason=${v.reason}` : ''} llm_calls=1 ` +
        `tokens_in=${v.tokensIn} tokens_out=${v.tokensOut} cost_usd=${v.costUsd == null ? 'unknown' : v.costUsd} ` +
        `input_tokens=${v.inputTokens} trimmed=${v.trimmed.length ? v.trimmed.join(',') : 'none'} ` +
        `dropped_refs=${v.dropped} model=${v.model}`,
    );
  }

  /** Changed files with role and +/- counts: smart-diff first, then a GitHub detail refresh (AC-40). */
  private async loadFiles(workspaceId: string, prId: string): Promise<BriefFileStat[]> {
    const fromSmartDiff = async (): Promise<BriefFileStat[]> => {
      const sd = await this.container.smartDiff.get(workspaceId, prId);
      return sd.groups.flatMap((g) =>
        g.files.map((f) => ({ path: f.path, role: g.role, additions: f.additions, deletions: f.deletions })),
      );
    };
    const first = await fromSmartDiff();
    if (first.length > 0) return first;
    // pr_files stays empty until the detail was opened once; refresh it (persists pr_files).
    try {
      const detail = await this.container.pulls.getDetail(workspaceId, prId);
      const again = await fromSmartDiff();
      if (again.length > 0) return again;
      return detail.files.map((f) => ({ path: f.path, role: 'core', additions: f.additions, deletions: f.deletions }));
    } catch (err) {
      this.log.warn({ prId, err: err instanceof Error ? err.message : String(err) }, 'pr brief: PR files unavailable');
      return [];
    }
  }

  private async loadBlast(
    workspaceId: string,
    prId: string,
  ): Promise<{ blast: BlastRadius | null; blastReason: string | null }> {
    try {
      const b = await this.container.blast.get(workspaceId, prId, this.log);
      if (b.degraded) return { blast: null, blastReason: b.reason ?? 'no_data' };
      return { blast: b, blastReason: null };
    } catch (err) {
      this.log.warn({ prId, err: err instanceof Error ? err.message : String(err) }, 'pr brief: blast radius unavailable');
      return { blast: null, blastReason: 'unavailable' };
    }
  }

  /**
   * AC-26: documents of the agents that reviewed this PR (latest done runs);
   * with no finished run, those of the workspace's enabled agents. Best-effort.
   */
  private async loadSpecs(
    workspaceId: string,
    prId: string,
    repoRow: { owner: string; name: string },
    baseBranch: string,
  ): Promise<{ docs: { path: string; content: string }[]; attachedPaths: number }> {
    try {
      let agentIds = await this.repo.latestDoneRunAgentIds(workspaceId, prId);
      if (agentIds.length === 0) agentIds = await this.repo.enabledAgentIds(workspaceId);
      const pc = this.container.projectContext;
      const { agentPaths, skills } = await pc.docSourcesForAgents(workspaceId, agentIds);
      const attached = new Set([...agentPaths, ...skills.flatMap((s) => s.paths)]);
      if (attached.size === 0) return { docs: [], attachedPaths: 0 };
      const res = await pc.resolveForRun({
        repo: { owner: repoRow.owner, name: repoRow.name },
        baseBranch,
        agentPaths,
        skills,
        log: { info: (msg) => this.log.info({ prId }, msg) },
      });
      return { docs: res.docs, attachedPaths: attached.size };
    } catch (err) {
      this.log.warn({ prId, err: err instanceof Error ? err.message : String(err) }, 'pr brief: project context unavailable');
      return { docs: [], attachedPaths: 0 };
    }
  }
}
