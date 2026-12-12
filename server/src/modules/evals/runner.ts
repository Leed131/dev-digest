/**
 * Eval Pipeline — background executor of one eval run (Application).
 *
 * Reads ONLY the run's frozen `cases_snapshot` (never the live eval_cases
 * table), so editing a case after the run started cannot change it (AC-16).
 * Each case goes through the same reviewer-core review used for PRs, with the
 * mandatory grounding gate; scoring is the pure `scoreCase` / `aggregate`.
 * One case failing (provider error, invalid JSON) is recorded as `error` and
 * the run continues (AC-19).
 */
import type { LLMProvider, UnifiedDiff } from '@devdigest/shared';
import { EvalCaseSnapshot, EvalRunConfig, type EvalScoredFinding } from '@devdigest/shared';
import type { ReviewInput, ReviewOutcome } from '@devdigest/reviewer-core';
import { aggregate, scoreCase, type AggregateInput, type CaseOutcome } from './scoring.js';
import type { EvalRunRow, NewEvalRun, NewEvalRunResult } from './repository.js';
import type { Logger } from '../reviews/run-executor.js';

/** The narrow persistence port the runner needs (fakeable in unit tests). */
export interface EvalRunStore {
  getRunById(id: string): Promise<EvalRunRow | undefined>;
  insertResult(values: NewEvalRunResult): Promise<void>;
  completeRun(id: string, patch: Partial<NewEvalRun>): Promise<void>;
}

export interface EvalRunnerDeps {
  store: EvalRunStore;
  /** Resolve the agent's provider (throws when the key is missing). */
  llm: (provider: string) => Promise<LLMProvider>;
  /** reviewer-core `reviewPullRequest` (injected so tests can stub it). */
  review: (input: ReviewInput) => Promise<ReviewOutcome>;
  parseDiff: (raw: string) => UnifiedDiff;
  logger?: Logger;
  now?: () => number;
}

const toScored = (f: {
  file: string;
  start_line: number;
  end_line: number;
  severity?: string | null;
  category?: string | null;
  title?: string | null;
}): EvalScoredFinding => ({
  file: f.file,
  start_line: f.start_line,
  end_line: f.end_line,
  severity: f.severity ?? null,
  category: f.category ?? null,
  title: f.title ?? null,
});

export class EvalRunner {
  constructor(private deps: EvalRunnerDeps) {}

  /** Execute a run that is already persisted with status `running`. */
  async execute(runId: string, skillBodies: string[]): Promise<void> {
    const { store, logger } = this.deps;
    const now = this.deps.now ?? Date.now;
    const started = now();
    const run = await store.getRunById(runId);
    if (!run) throw new Error(`eval run ${runId} not found`);

    const config = EvalRunConfig.parse(run.configSnapshot);
    const cases = EvalCaseSnapshot.array().parse(run.casesSnapshot);

    let llm: LLMProvider;
    try {
      llm = await this.deps.llm(config.provider);
    } catch (err) {
      await store.completeRun(runId, {
        status: 'failed',
        error: (err as Error).message,
        finishedAt: new Date(),
        durationMs: now() - started,
      });
      return;
    }

    const scored: AggregateInput[] = [];
    let tokensIn = 0;
    let tokensOut = 0;
    let cost: number | null = 0;

    for (const c of cases) {
      const caseStart = now();
      try {
        const diff = this.deps.parseDiff(c.input_diff);
        const outcome = await this.deps.review({
          systemPrompt: config.system_prompt,
          model: config.model,
          llm,
          diff,
          strategy: 'single-pass',
          ...(skillBodies.length > 0 ? { skills: skillBodies } : {}),
          task: 'Review this change. Report only real problems, each grounded in the diff lines.',
          maxRetries: 1,
          sessionId: `eval:${runId}:${c.name}`,
        });
        const caseOutcome: CaseOutcome = {
          findings: outcome.review.findings.map(toScored),
          dropped: outcome.dropped.map((d) => ({ finding: toScored(d.finding), reason: d.reason })),
        };
        const score = scoreCase(c, caseOutcome);
        tokensIn += outcome.tokensIn;
        tokensOut += outcome.tokensOut;
        cost = cost == null || outcome.costUsd == null ? null : cost + outcome.costUsd;
        await store.insertResult({
          runId,
          caseId: c.id,
          caseName: c.name,
          status: score.status,
          findings: caseOutcome.findings,
          dropped: caseOutcome.dropped,
          matched: score.matched,
          falsePositives: score.false_positives,
          tokensIn: outcome.tokensIn,
          tokensOut: outcome.tokensOut,
          costUsd: outcome.costUsd,
          durationMs: now() - caseStart,
          error: null,
        });
        // Only after the row is stored, so a failed insert is not counted twice.
        scored.push({ status: score.status, score, outcome: caseOutcome });
      } catch (err) {
        logger?.warn({ runId, case: c.name, err: (err as Error).message }, 'eval: case failed');
        scored.push({ status: 'error' });
        await store.insertResult({
          runId,
          caseId: c.id,
          caseName: c.name,
          status: 'error',
          findings: [],
          dropped: [],
          matched: [],
          falsePositives: [],
          durationMs: now() - caseStart,
          error: (err as Error).message.slice(0, 500),
        });
      }
    }

    const m = aggregate(scored);
    await store.completeRun(runId, {
      status: 'succeeded',
      finishedAt: new Date(),
      durationMs: now() - started,
      recall: m.recall,
      precision: m.precision,
      citationAccuracy: m.grounding_pass_rate,
      invalidCitations: m.invalid_citations,
      casesPassed: m.cases_passed,
      casesTotal: m.cases_total,
      tokensIn,
      tokensOut,
      costUsd: cost,
    });
    logger?.info(
      { runId, recall: m.recall, precision: m.precision, grounding: m.grounding_pass_rate },
      `eval: run done ${m.cases_passed}/${m.cases_total} passed`,
    );
  }
}
