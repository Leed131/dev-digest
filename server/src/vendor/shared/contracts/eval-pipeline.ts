import { z } from 'zod';
import { Severity, FindingCategory } from './findings.js';

/**
 * L06 Eval Pipeline — regression set for product reviewer agents.
 * Spec: specs/eval-pipeline.md (SPEC-2026-12-10-eval-pipeline).
 *
 * This file MUST stay identical in server/ and client/ vendored copies
 * (only the `.js` import suffix may differ) — guarded by a test in
 * `pnpm verify:l06`. Names are prefixed so they do not clash with the
 * template's `EvalCase` / `EvalRun` / `EvalDashboard` shapes.
 */

// ---------------------------------------------------------------- expectations

export const EvalExpectationKind = z.enum(['must_find', 'must_not_flag']);
export type EvalExpectationKind = z.infer<typeof EvalExpectationKind>;

export const EvalExpectation = z
  .object({
    kind: EvalExpectationKind,
    file: z.string().min(1),
    start_line: z.number().int().min(1),
    end_line: z.number().int().min(1),
    severity: Severity.nullish(),
    category: FindingCategory.nullish(),
    title: z.string().nullish(),
  })
  .refine((e) => e.end_line >= e.start_line, {
    message: 'end_line must be >= start_line',
    path: ['end_line'],
  });
export type EvalExpectation = z.infer<typeof EvalExpectation>;

export const EvalExpectations = z.array(EvalExpectation).max(20);
export type EvalExpectations = z.infer<typeof EvalExpectations>;

// ---------------------------------------------------------------- cases

export const EvalCaseStatus = z.enum(['draft', 'active', 'disabled']);
export type EvalCaseStatus = z.infer<typeof EvalCaseStatus>;

/** Where a case came from (finding-based cases only). */
export const EvalCaseSource = z.object({
  finding_id: z.string(),
  review_id: z.string().nullish(),
  pr_number: z.number().int().nullish(),
  repo: z.string().nullish(),
  finding_state: z.enum(['accepted', 'dismissed']),
});
export type EvalCaseSource = z.infer<typeof EvalCaseSource>;

/** Max size of a case diff snapshot (cost guard). */
export const EVAL_CASE_MAX_DIFF_BYTES = 200_000;

/** Create / update payload for an agent's eval case. */
export const EvalCaseUpsert = z.object({
  name: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9][a-z0-9-]*$/, 'use lowercase letters, digits and dashes'),
  input_diff: z.string().min(1).max(EVAL_CASE_MAX_DIFF_BYTES),
  expectations: EvalExpectations,
  status: EvalCaseStatus.default('active'),
  source_finding_id: z.string().uuid().nullish(),
  notes: z.string().max(2000).nullish(),
});
export type EvalCaseUpsert = z.infer<typeof EvalCaseUpsert>;
/** Caller-facing input (defaults optional). */
export type EvalCaseUpsertBody = z.input<typeof EvalCaseUpsert>;

/** A persisted eval case as returned by the API. */
export const EvalCaseRecord = z.object({
  id: z.string(),
  owner_kind: z.enum(['skill', 'agent']),
  owner_id: z.string(),
  name: z.string(),
  status: EvalCaseStatus,
  input_diff: z.string(),
  expectations: EvalExpectations,
  source_finding_id: z.string().nullable(),
  source: EvalCaseSource.nullable(),
  notes: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type EvalCaseRecord = z.infer<typeof EvalCaseRecord>;

/** Latest result of a case in a full-suite run (Evals tab row). */
export const EvalCaseLastResult = z.object({
  run_id: z.string(),
  status: z.enum(['passed', 'failed', 'error']),
  expected: z.number().int(),
  got: z.number().int(),
  ran_at: z.string(),
  cost_usd: z.number().nullable(),
  duration_ms: z.number().int(),
});
export type EvalCaseLastResult = z.infer<typeof EvalCaseLastResult>;

export const EvalCaseListItem = EvalCaseRecord.extend({
  last_result: EvalCaseLastResult.nullable(),
});
export type EvalCaseListItem = z.infer<typeof EvalCaseListItem>;

/** Preview of a case built from a finding — nothing is persisted yet. */
export const EvalCaseDraft = z.object({
  agent_id: z.string(),
  agent_name: z.string(),
  case: EvalCaseUpsert,
  source: EvalCaseSource,
  existing_case_id: z.string().nullable(),
});
export type EvalCaseDraft = z.infer<typeof EvalCaseDraft>;

// ---------------------------------------------------------------- runs

export const EvalRunScope = z.enum(['suite', 'case']);
export type EvalRunScope = z.infer<typeof EvalRunScope>;

export const EvalRunStatus = z.enum(['running', 'succeeded', 'failed']);
export type EvalRunStatus = z.infer<typeof EvalRunStatus>;

export const StartEvalRunBody = z.object({
  scope: EvalRunScope.default('suite'),
  case_id: z.string().uuid().nullish(),
});
export type StartEvalRunBody = z.input<typeof StartEvalRunBody>;

/** Frozen agent config used by a run (no lookups into mutable tables later). */
export const EvalRunConfig = z.object({
  provider: z.string(),
  model: z.string(),
  system_prompt: z.string(),
  strategy: z.string(),
  prompt_version: z.number().int(),
  skills: z.array(
    z.object({ id: z.string(), name: z.string(), version: z.number().int().nullable() }),
  ),
});
export type EvalRunConfig = z.infer<typeof EvalRunConfig>;

/** Mechanical metrics (computed by code, never by an LLM). null = empty denominator. */
export const EvalMetrics = z.object({
  recall: z.number().min(0).max(1).nullable(),
  precision: z.number().min(0).max(1).nullable(),
  grounding_pass_rate: z.number().min(0).max(1).nullable(),
  invalid_citations: z.number().int(),
  cases_passed: z.number().int(),
  cases_total: z.number().int(),
});
export type EvalMetrics = z.infer<typeof EvalMetrics>;

export const EvalRunSummary = z.object({
  id: z.string(),
  agent_id: z.string(),
  agent_name: z.string().nullish(),
  scope: EvalRunScope,
  status: EvalRunStatus,
  started_at: z.string(),
  finished_at: z.string().nullable(),
  dataset_version: z.string(),
  prompt_version: z.number().int(),
  provider: z.string(),
  model: z.string(),
  metrics: EvalMetrics,
  cost_usd: z.number().nullable(),
  tokens_in: z.number().int(),
  tokens_out: z.number().int(),
  duration_ms: z.number().int().nullable(),
  trials: z.number().int(),
  error: z.string().nullable(),
});
export type EvalRunSummary = z.infer<typeof EvalRunSummary>;

/** A finding as seen by the scorer (subset of Finding). */
export const EvalScoredFinding = z.object({
  file: z.string(),
  start_line: z.number().int(),
  end_line: z.number().int(),
  severity: z.string().nullish(),
  category: z.string().nullish(),
  title: z.string().nullish(),
});
export type EvalScoredFinding = z.infer<typeof EvalScoredFinding>;

export const EvalCaseResult = z.object({
  case_id: z.string(),
  case_name: z.string(),
  status: z.enum(['passed', 'failed', 'error']),
  findings: z.array(EvalScoredFinding),
  dropped: z.array(z.object({ finding: EvalScoredFinding, reason: z.string() })),
  /** must_find expectation index → indexes of grounded findings that matched it. */
  matched: z.array(z.object({ expectation_index: z.number().int(), finding_indexes: z.array(z.number().int()) })),
  /** must_not_flag hits: expectation index → finding indexes. */
  false_positives: z.array(
    z.object({ expectation_index: z.number().int(), finding_indexes: z.array(z.number().int()) }),
  ),
  cost_usd: z.number().nullable(),
  duration_ms: z.number().int(),
  error: z.string().nullable(),
});
export type EvalCaseResult = z.infer<typeof EvalCaseResult>;

export const EvalCaseSnapshot = z.object({
  id: z.string(),
  name: z.string(),
  input_diff: z.string(),
  expectations: EvalExpectations,
});
export type EvalCaseSnapshot = z.infer<typeof EvalCaseSnapshot>;

export const EvalRunDetail = EvalRunSummary.extend({
  config: EvalRunConfig,
  cases_snapshot: z.array(EvalCaseSnapshot),
  results: z.array(EvalCaseResult),
});
export type EvalRunDetail = z.infer<typeof EvalRunDetail>;

// ---------------------------------------------------------------- dashboard

export const EvalAgentOverview = z.object({
  agent_id: z.string(),
  name: z.string(),
  model: z.string(),
  cases_active: z.number().int(),
  last_run: EvalRunSummary.nullable(),
  /** Recall of the last ≤ 10 finished suite runs, oldest first (sparkline). */
  recall_trend: z.array(z.number().nullable()),
});
export type EvalAgentOverview = z.infer<typeof EvalAgentOverview>;

export const EvalPipelineDashboard = z.object({
  agents: z.array(EvalAgentOverview),
  recent_runs: z.array(EvalRunSummary),
});
export type EvalPipelineDashboard = z.infer<typeof EvalPipelineDashboard>;

export const RunAllEvalsResult = z.object({
  started: z.array(z.object({ agent_id: z.string(), run_id: z.string() })),
  skipped: z.array(z.object({ agent_id: z.string(), reason: z.string() })),
});
export type RunAllEvalsResult = z.infer<typeof RunAllEvalsResult>;
