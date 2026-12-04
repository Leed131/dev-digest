import { z } from 'zod';
import type { ApiReview, ApiRunSummary, Severity } from './api-client.js';

/**
 * Compact, structured verdict of one finished review run — what `get_findings`
 * and `run_agent_on_pr` return. Only the fields an agent needs to answer
 * "are there critical findings, where, why": no trace, no prompt, no tokens.
 */

export const SEVERITIES = ['CRITICAL', 'WARNING', 'SUGGESTION'] as const;
const RANK: Record<Severity, number> = { CRITICAL: 0, WARNING: 1, SUGGESTION: 2 };

/** Text fields are clipped so one call stays at a few thousand tokens. */
export const RATIONALE_MAX = 400;
export const SUGGESTION_MAX = 240;
export const SUMMARY_MAX = 600;

/**
 * Nullable output fields as `anyOf: [T, {type: "null"}]` instead of
 * `type: [T, "null"]`: the type-array form is flagged as non-portable by the
 * MCP Inspector schema lint (single-`type` dialects such as Gemini's reject
 * it). zod-to-json-schema only collapses check-free primitives into a type
 * array, so these carry a no-op check to keep the anyOf form.
 */
export const nullableString = () => z.string().min(0).nullable();
export const nullableNumber = () => z.number().finite().nullable();

export const FindingOut = z.object({
  severity: z.enum(SEVERITIES),
  category: z.string(),
  title: z.string(),
  location: z.string().describe('file:start-end'),
  rationale: z.string(),
  suggestion: z.string().optional(),
});

export const VerdictShape = {
  repo: z.string(),
  pr: z.number().int(),
  run_id: nullableString(),
  agent: nullableString(),
  status: z.string().describe('done | running | failed | cancelled'),
  verdict: z.enum(['request_changes', 'approve', 'comment']).nullable(),
  score: z.number().int().nullable().describe('0-100, higher is better'),
  summary: nullableString(),
  counts: z.object({ CRITICAL: z.number().int(), WARNING: z.number().int(), SUGGESTION: z.number().int() }),
  has_critical: z.boolean(),
  findings: z.array(FindingOut),
  omitted: z.number().int().describe('findings left out by min_severity or limit'),
  cost_usd: nullableNumber(),
  error: z.string().optional(),
  hint: z.string().optional(),
};
export const Verdict = z.object(VerdictShape);
export type Verdict = z.infer<typeof Verdict>;

export function clip(s: string | null | undefined, max: number): string {
  const t = (s ?? '').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export interface VerdictOptions {
  minSeverity?: Severity;
  limit?: number;
}

/** Build the compact verdict from a persisted review (dismissed findings excluded). */
export function toVerdict(
  ctx: { repo: string; pr: number },
  review: ApiReview,
  run: ApiRunSummary | undefined,
  opts: VerdictOptions = {},
): Verdict {
  const live = review.findings.filter((f) => !f.dismissed_at);
  const counts = { CRITICAL: 0, WARNING: 0, SUGGESTION: 0 };
  for (const f of live) counts[f.severity] += 1;

  const maxRank = RANK[opts.minSeverity ?? 'SUGGESTION'];
  const limit = opts.limit ?? 20;
  const eligible = live
    .filter((f) => RANK[f.severity] <= maxRank)
    .sort((a, b) => RANK[a.severity] - RANK[b.severity] || b.confidence - a.confidence);
  const shown = eligible.slice(0, limit);

  return {
    repo: ctx.repo,
    pr: ctx.pr,
    run_id: review.run_id,
    agent: review.agent_name ?? run?.agent_name ?? null,
    status: run?.status ?? 'done',
    verdict: review.verdict,
    score: review.score,
    summary: review.summary ? clip(review.summary, SUMMARY_MAX) : null,
    counts,
    has_critical: counts.CRITICAL > 0,
    findings: shown.map((f) => ({
      severity: f.severity,
      category: f.category,
      title: f.title,
      location: f.start_line === f.end_line ? `${f.file}:${f.start_line}` : `${f.file}:${f.start_line}-${f.end_line}`,
      rationale: clip(f.rationale, RATIONALE_MAX),
      ...(f.suggestion ? { suggestion: clip(f.suggestion, SUGGESTION_MAX) } : {}),
    })),
    omitted: live.length - shown.length,
    cost_usd: review.cost_usd ?? run?.cost_usd ?? null,
  };
}

/** A verdict for a run that produced no review (still running, failed, cancelled). */
export function pendingVerdict(
  ctx: { repo: string; pr: number },
  run: ApiRunSummary,
  hint: string,
): Verdict {
  return {
    repo: ctx.repo,
    pr: ctx.pr,
    run_id: run.run_id,
    agent: run.agent_name,
    status: run.status ?? 'unknown',
    verdict: null,
    score: null,
    summary: null,
    counts: { CRITICAL: 0, WARNING: 0, SUGGESTION: 0 },
    has_critical: false,
    findings: [],
    omitted: 0,
    cost_usd: run.cost_usd ?? null,
    ...(run.error ? { error: clip(run.error, SUMMARY_MAX) } : {}),
    hint,
  };
}
