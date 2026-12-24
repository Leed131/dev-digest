import { z } from 'zod';
import { Severity } from './findings.js';

import { FindingRecord } from './review-api.js';

/**
 * A5 — Observability / Multi-agent contracts (L07).
 *
 * These sit alongside A2's `review-api.ts`:
 *   - MultiAgentRun        GET /multi-agent-runs/:id (a multi-agent run is
 *                          started via POST /pulls/:id/review {agentIds})
 *   - MultiAgentRunSummary GET /pulls/:id/multi-agent-runs (recent runs)
 *   - RepoMultiAgentRunSummary GET /repos/:id/multi-agent-runs (recent runs across the repo's PRs)
 *   - RunEstimate(s)       GET /run-estimates (per-agent duration/cost hints)
 *   - AgentColumn          one agent's column in the multi-agent view
 *   - Conflict / ConflictTake  cross-agent finding groups and each agent's take
 *   - AgentStats           per-agent quality aggregates (GET /agents/:id/stats)
 *   - CuratorResult        the cross-session memory curator outcome
 *
 * The single-document run trace itself stays in `contracts/trace.ts` (RunTrace).
 */

// ---------------------------------------------------------------------------
// Multi-Agent Review
// ---------------------------------------------------------------------------

/** A full persisted finding as surfaced in a multi-agent column, attributed to its agent + run. */
export const AgentColumnFinding = FindingRecord.extend({
  agent_id: z.string().nullable(),
  run_id: z.string(),
});
export type AgentColumnFinding = z.infer<typeof AgentColumnFinding>;

/** One agent's result column in the multi-agent review. */
export const AgentColumn = z.object({
  run_id: z.string(),
  /** Null when the agent was deleted after the run. */
  agent_id: z.string().nullable(),
  agent_name: z.string(),
  provider: z.string().nullable(),
  model: z.string().nullable(),
  status: z.enum(['running', 'done', 'failed', 'cancelled']),
  error: z.string().nullable(),
  verdict: z.string().nullable(),
  score: z.number().int().nullable(),
  summary: z.string().nullable(),
  duration_ms: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
  findings: z.array(AgentColumnFinding),
});
export type AgentColumn = z.infer<typeof AgentColumn>;

/** One agent's stance on a group of related findings. */
export const ConflictTake = z.object({
  agent_id: z.string().nullable(),
  run_id: z.string(),
  persona: z.string(),
  /** Severity if the agent flagged it, or 'ignored' when it did not. */
  verdict: z.union([Severity, z.literal('ignored')]),
  /** The agent's most severe finding in the group; null when ignored. */
  finding_id: z.string().nullable(),
  note: z.string(),
});
export type ConflictTake = z.infer<typeof ConflictTake>;

/**
 * A cross-agent finding group: findings from completed agents on the same file
 * with overlapping line ranges and a matching category or similar title.
 * `is_conflict` = at least one completed agent did not flag it, OR the agents
 * assigned divergent severities. Computed deterministically; not stored.
 */
export const Conflict = z.object({
  group_id: z.string(),
  file: z.string(),
  line: z.number().int(),
  start_line: z.number().int(),
  end_line: z.number().int(),
  title: z.string(),
  is_conflict: z.boolean(),
  takes: z.array(ConflictTake),
});
export type Conflict = z.infer<typeof Conflict>;

/** Response of GET /multi-agent-runs/:id. */
export const MultiAgentRun = z.object({
  id: z.string(),
  pr_id: z.string(),
  pr_number: z.number().int().nullish(),
  pr_title: z.string().nullish(),
  ran_at: z.string(),
  agent_count: z.number().int(),
  total_duration_ms: z.number().int(),
  total_cost_usd: z.number().nullable(),
  columns: z.array(AgentColumn),
  conflicts: z.array(Conflict),
});
export type MultiAgentRun = z.infer<typeof MultiAgentRun>;

/** One entry of GET /pulls/:id/multi-agent-runs (newest first, at most 10). */
export const MultiAgentRunSummary = z.object({
  id: z.string(),
  ran_at: z.string(),
  agent_count: z.number().int(),
});
export type MultiAgentRunSummary = z.infer<typeof MultiAgentRunSummary>;

/** A recent multi-agent run of a repo (any of its PRs), with its PR. */
export const RepoMultiAgentRunSummary = MultiAgentRunSummary.extend({
  pr_id: z.string(),
  pr_number: z.number().int(),
  pr_title: z.string(),
});
export type RepoMultiAgentRunSummary = z.infer<typeof RepoMultiAgentRunSummary>;

/** Per-agent estimate from its last successful local runs (any PR). */
export const RunEstimate = z.object({
  agent_id: z.string(),
  sample_size: z.number().int(),
  avg_duration_ms: z.number().int().nullable(),
  avg_cost_usd: z.number().nullable(),
});
export type RunEstimate = z.infer<typeof RunEstimate>;

/** Response of GET /run-estimates. */
export const RunEstimatesResponse = z.object({ estimates: z.array(RunEstimate) });
export type RunEstimatesResponse = z.infer<typeof RunEstimatesResponse>;

// ---------------------------------------------------------------------------
// Per-agent metrics: shared by Stats (GET /agents/:id/stats) and
// Agent Performance (GET /agents/performance)
// ---------------------------------------------------------------------------

/** A single (date, value) point for a sparkline/trend. */
export const StatPoint = z.object({ label: z.string(), value: z.number() });
export type StatPoint = z.infer<typeof StatPoint>;

/** Half-open reporting window [from, to), ISO instants. A run belongs to it by `ran_at`. */
export const StatsPeriod = z.object({ from: z.string(), to: z.string() });
export type StatsPeriod = z.infer<typeof StatsPeriod>;

/**
 * Where cost numbers come from. DevDigest records a cost when a run finishes
 * (provider-reported per call, or tokens x price table). There is no billing
 * import, so nothing is ever reconciled with a provider invoice.
 */
export const CostSource = z.literal('devdigest_estimate');
export type CostSource = z.infer<typeof CostSource>;

/** One cost segment; the segments of a breakdown add up to its total. */
export const CostSegment = z.object({
  /** Stable key: agent id or model slug; null = deleted agents / unknown model. */
  key: z.string().nullable(),
  label: z.string(),
  value: z.number(),
  runs: z.number().int(),
});
export type CostSegment = z.infer<typeof CostSegment>;

/** Aggregates of one set of runs. Every screen gets them from the same server function. */
export const AgentMetrics = z.object({
  /** Finished runs in the period: done + failed + cancelled, local + CI. */
  runs: z.number().int(),
  /** Failed or cancelled runs (included in `runs`). */
  unsuccessful_runs: z.number().int(),
  /** Stored findings; only these can be accepted or dismissed. */
  findings_total: z.number().int(),
  accepted: z.number().int(),
  dismissed: z.number().int(),
  /** Findings nobody has accepted or dismissed yet; not part of accept_rate. */
  pending: z.number().int(),
  /** Denominator of accept_rate: accepted + dismissed. */
  decisions: z.number().int(),
  /** Headline quality signal: accepted / decisions, 0..1; null without decisions. */
  accept_rate: z.number().nullable(),
  dismiss_rate: z.number().nullable(),
  /** Findings a run reported but DevDigest has no rows for (CI runs send counts only). */
  findings_without_details: z.number().int(),
  /** Over successful runs, from the count each run reported. */
  avg_findings_per_run: z.number().nullable(),
  /** Sum over runs that recorded a cost; null when none did. */
  total_cost_usd: z.number().nullable(),
  /** Runs left out of the cost numbers because no cost was recorded. */
  runs_without_cost: z.number().int(),
  /** total_cost_usd / runs that recorded a cost. */
  avg_cost_usd: z.number().nullable(),
  /** Over successful runs. */
  avg_latency_ms: z.number().nullable(),
  last_run_at: z.string().nullable(),
  findings_by_severity: z.object({
    CRITICAL: z.number().int(),
    WARNING: z.number().int(),
    SUGGESTION: z.number().int(),
  }),
  /** Split by the model each run used, not by the agent's current model. */
  cost_by_model: z.array(CostSegment),
});
export type AgentMetrics = z.infer<typeof AgentMetrics>;

/** Response of GET /agents/:id/stats. */
export const AgentStats = AgentMetrics.extend({
  agent_id: z.string(),
  agent_name: z.string(),
  period: StatsPeriod,
  /** Below this many decisions accept_rate is a small sample. */
  min_decisions: z.number().int(),
  cost_source: CostSource,
  /** Findings per run for the most recent successful runs (oldest→newest). */
  trend: z.array(StatPoint),
});
export type AgentStats = z.infer<typeof AgentStats>;

// ---------------------------------------------------------------------------
// Cross-session memory curator
// ---------------------------------------------------------------------------

/** A merge the curator performed (or would perform in dry-run). */
export const CuratorMerge = z.object({
  kept_id: z.string(),
  merged_ids: z.array(z.string()),
  content: z.string(),
  similarity: z.number(),
});
export type CuratorMerge = z.infer<typeof CuratorMerge>;

export const CuratorResult = z.object({
  scanned: z.number().int(),
  merges: z.array(CuratorMerge),
  removed: z.number().int(),
  dry_run: z.boolean(),
});
export type CuratorResult = z.infer<typeof CuratorResult>;
