import type { Container } from '../../platform/container.js';
import type { PrIntentRecord, TraceIntent } from '@devdigest/shared';
import { classifyIntent } from '@devdigest/reviewer-core';
import { ExternalServiceError, NotFoundError } from '../../platform/errors.js';
import type { PullRow } from '../../db/rows.js';
import type * as schema from '../../db/schema.js';
import { resolveFeatureModel } from '../settings/feature-models.js';
// The diff loader is the one shared way to get a PR's UnifiedDiff.
import { loadDiff } from '../_shared/diff-loader.js';
import type { IntentForReview } from './types.js';
import { IntentRepository, type IntentRow } from './repository.js';
import {
  describeSources,
  extractLinks,
  reusedTrace,
  shortSha,
  toIntentDto,
  toReviewIntent,
} from './helpers.js';
import { readSources } from './sources.js';
import { randomUUID } from 'node:crypto';
import { logPromptAssembled, type OpsSink } from '../../platform/prompt-log.js';

type RepoRow = typeof schema.repos.$inferSelect;
type Diff = Awaited<ReturnType<typeof loadDiff>>;

/** Log sink: section names, lengths, token estimates, model, refs and statuses only. */
export type IntentLog = (msg: string, data?: unknown) => void;

/** Ops-only sink (pino, never the SSE bus) plus the runs this intent serves. */
export interface IntentOps {
  ops: OpsSink;
  runIds?: string[];
}

const formatCost = (usd: number | null) => (usd == null ? 'unknown' : `$${usd.toFixed(4)}`);

/**
 * Intent layer use cases: derive what a PR is meant to do with one cheap,
 * separate model call (PR text + linked sources + file/hunk-header outline,
 * never diff bodies), persist it per PR + head sha, and hand it to reviews.
 */
export class IntentService {
  private repo: IntentRepository;

  constructor(private container: Container) {
    this.repo = new IntentRepository(container.db);
  }

  async get(workspaceId: string, prId: string): Promise<PrIntentRecord | null> {
    const pull = await this.requirePull(workspaceId, prId);
    const row = await this.repo.get(workspaceId, prId);
    return row ? toIntentDto(row, pull.headSha) : null;
  }

  /** Re-run the classifier for the PR's current head (user action). */
  async detect(workspaceId: string, prId: string, log?: IntentLog, ops?: IntentOps): Promise<PrIntentRecord> {
    const pull = await this.requirePull(workspaceId, prId);
    const repo = await this.repo.getRepo(workspaceId, pull.repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    const diff = await loadDiff(this.container, this.container.reviewRepo, workspaceId, pull, repo);
    const { row } = await this.derive(workspaceId, pull, repo, diff, log, ops);
    return toIntentDto(row, pull.headSha);
  }

  /**
   * Intent for a review run: reuse the stored one when it was derived for the
   * same head sha, otherwise (missing or stale) derive it again. Best-effort:
   * any failure is logged and the review runs without intent.
   */
  async ensureForReview(
    workspaceId: string,
    pull: PullRow,
    repo: RepoRow,
    diff: Diff,
    log: IntentLog,
    ops?: IntentOps,
  ): Promise<IntentForReview | undefined> {
    try {
      const existing = await this.repo.get(workspaceId, pull.id);
      if (existing && existing.headSha === pull.headSha) {
        log(`Intent: reused (head ${shortSha(pull.headSha)})`);
        return { intent: toReviewIntent(existing), trace: reusedTrace(existing) };
      }
      if (existing) log(`Intent: stored intent is for an older head (${shortSha(existing.headSha)}); re-detecting`);
      const { row, trace } = await this.derive(workspaceId, pull, repo, diff, log, ops);
      return { intent: toReviewIntent(row), trace };
    } catch (err) {
      log(`Intent: unavailable, reviewing without it (${(err as Error).name})`);
      return undefined;
    }
  }

  private async derive(
    workspaceId: string,
    pull: PullRow,
    repo: RepoRow,
    diff: Diff,
    log: IntentLog = () => undefined,
    ops?: IntentOps,
  ): Promise<{ row: IntentRow; trace: TraceIntent }> {
    const started = Date.now();
    const repoRef = { owner: repo.owner, name: repo.name };
    const choice = await resolveFeatureModel(this.container, workspaceId, 'review_intent');
    const llm = await this.container.llm(choice.provider);

    const links = extractLinks(pull.body ?? '', repoRef);
    const sources = await readSources(this.container, repoRef, pull.headSha, links);

    const result = await classifyIntent({
      title: pull.title,
      body: pull.body ?? '',
      sources,
      diff,
      llm,
      model: choice.model,
      sessionId: `${repo.owner}/${repo.name}#${pull.number}:intent`,
    });
    // Section metadata only (no PR text / source refs); logged on success and failure.
    logPromptAssembled(ops?.ops, this.container.config.promptLog, {
      call: 'intent',
      correlationId: randomUUID(),
      model: choice.model,
      provider: choice.provider,
      sections: result.sections,
      totalTokens: result.promptTokens.total,
      prId: pull.id,
      ...(ops?.runIds ? { runIds: ops.runIds } : {}),
    });
    const p = result.promptTokens;
    log(
      `Intent classifier: ${choice.provider}/${choice.model}, ~${p.total} tokens ` +
        `(title ${p.title}, body ${p.body}, sources ${sources.length} (~${p.sources}), files ${p.files})`,
      { provider: choice.provider, model: choice.model, prompt_tokens: p },
    );
    log(`Intent sources: ${describeSources(result.intent.sources)}`);
    if (result.failed) {
      const reason = result.errorReason ?? 'unknown';
      log(`Intent classifier failed (${result.errorName ?? 'Error'}, reason: ${reason}) — model ${choice.provider}/${choice.model}`, {
        reason,
        provider: choice.provider,
        model: choice.model,
      });
      throw new ExternalServiceError(`Intent classifier failed (${reason})`, {
        reason,
        model: `${choice.provider}/${choice.model}`,
      });
    }

    const { intent } = result;
    const row = await this.repo.upsert(workspaceId, pull.id, {
      headSha: pull.headSha,
      intent: intent.summary,
      inScope: intent.in_scope,
      outOfScope: intent.out_of_scope,
      confidence: intent.confidence,
      sources: intent.sources,
      missingContext: intent.missing_context,
      provider: choice.provider,
      model: choice.model,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      costUsd: result.costUsd,
    });
    log(
      `Intent done: ${intent.in_scope.length} in scope / ${intent.out_of_scope.length} out of scope, ` +
        `cost ${formatCost(result.costUsd)}, confidence ${intent.confidence.toFixed(2)}`,
    );
    const trace: TraceIntent = {
      provider: choice.provider,
      model: choice.model,
      reused: false,
      head_sha: pull.headSha,
      confidence: intent.confidence,
      sources: intent.sources,
      missing_context: intent.missing_context,
      tokens_in: result.tokensIn,
      tokens_out: result.tokensOut,
      cost_usd: result.costUsd,
      duration_ms: Date.now() - started,
      prompt_tokens: p,
    };
    return { row, trace };
  }

  private async requirePull(workspaceId: string, prId: string): Promise<PullRow> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    return pull;
  }
}
