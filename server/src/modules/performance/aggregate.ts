import type { AgentMetrics, CostSegment, StatPoint } from '@devdigest/shared';
import { DAY_MS, HOUR_MS, MAX_SERIES_POINTS, MIN_DECISIONS, TREND_WINDOW, UNKNOWN_MODEL_NAME } from './constants.js';

/**
 * The ONE place where runs become metrics. Both the agent Stats tab and the
 * Agent Performance dashboard call `aggregateRuns`, so their numbers cannot
 * diverge. Pure functions: no I/O, no clock.
 */

/** One finished run with its findings already counted (from the repository). */
export interface RunFact {
  runId: string;
  /** Null when the agent was deleted after the run. */
  agentId: string | null;
  ranAt: Date;
  model: string | null;
  status: string | null;
  durationMs: number | null;
  costUsd: number | null;
  findingsCount: number | null;
  findings: {
    total: number;
    accepted: number;
    dismissed: number;
    critical: number;
    warning: number;
    suggestion: number;
  };
}

export interface Period {
  from: Date;
  to: Date;
}

const sum = (values: number[]): number => values.reduce((n, v) => n + v, 0);
const present = (values: (number | null)[]): number[] => values.filter((v): v is number => v !== null);
const average = (values: number[]): number | null => (values.length > 0 ? sum(values) / values.length : null);

/** accepted / decisions, or null when nobody decided anything (never 0%). */
export function acceptRate(accepted: number, dismissed: number): number | null {
  const decisions = accepted + dismissed;
  return decisions > 0 ? accepted / decisions : null;
}

export function hasEnoughDecisions(m: Pick<AgentMetrics, 'decisions'>): boolean {
  return m.decisions >= MIN_DECISIONS;
}

/** Split recorded cost by a key; runs without a cost are left out. Largest first. */
export function costBreakdown(
  runs: RunFact[],
  keyOf: (run: RunFact) => string | null,
  labelOf: (key: string | null) => string,
): CostSegment[] {
  const byKey = new Map<string | null, { value: number; runs: number }>();
  for (const run of runs) {
    if (run.costUsd === null) continue;
    const key = keyOf(run);
    const entry = byKey.get(key) ?? { value: 0, runs: 0 };
    byKey.set(key, { value: entry.value + run.costUsd, runs: entry.runs + 1 });
  }
  return [...byKey.entries()]
    .map(([key, entry]) => ({ key, label: labelOf(key), ...entry }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export function costByModel(runs: RunFact[]): CostSegment[] {
  return costBreakdown(
    runs,
    (r) => r.model,
    (model) => model ?? UNKNOWN_MODEL_NAME,
  );
}

export function aggregateRuns(runs: RunFact[]): AgentMetrics {
  const done = runs.filter((r) => r.status === 'done');
  const costs = present(runs.map((r) => r.costUsd));
  const latency = average(present(done.map((r) => r.durationMs)));
  const accepted = sum(runs.map((r) => r.findings.accepted));
  const dismissed = sum(runs.map((r) => r.findings.dismissed));
  const total = sum(runs.map((r) => r.findings.total));
  const rate = acceptRate(accepted, dismissed);
  const lastRunMs = runs.reduce((latest, r) => Math.max(latest, r.ranAt.getTime()), 0);

  return {
    runs: runs.length,
    unsuccessful_runs: runs.length - done.length,
    findings_total: total,
    accepted,
    dismissed,
    pending: total - accepted - dismissed,
    decisions: accepted + dismissed,
    accept_rate: rate,
    dismiss_rate: rate === null ? null : 1 - rate,
    findings_without_details: sum(runs.map((r) => Math.max(0, (r.findingsCount ?? 0) - r.findings.total))),
    avg_findings_per_run: average(present(done.map((r) => r.findingsCount))),
    total_cost_usd: costs.length > 0 ? sum(costs) : null,
    runs_without_cost: runs.length - costs.length,
    avg_cost_usd: average(costs),
    avg_latency_ms: latency === null ? null : Math.round(latency),
    last_run_at: runs.length > 0 ? new Date(lastRunMs).toISOString() : null,
    findings_by_severity: {
      CRITICAL: sum(runs.map((r) => r.findings.critical)),
      WARNING: sum(runs.map((r) => r.findings.warning)),
      SUGGESTION: sum(runs.map((r) => r.findings.suggestion)),
    },
    cost_by_model: costByModel(runs),
  };
}

/** Findings per run for the last successful runs. `runs` must be oldest→newest. */
export function findingsTrend(runs: RunFact[]): StatPoint[] {
  return runs
    .filter((r) => r.status === 'done')
    .slice(-TREND_WINDOW)
    .map((r) => ({ label: r.ranAt.toISOString(), value: r.findingsCount ?? 0 }));
}

/** Runs per equal time bucket; the smallest bucket that keeps the series readable. */
export function runsSeries(runs: RunFact[], period: Period): StatPoint[] {
  const from = period.from.getTime();
  const span = period.to.getTime() - from;
  const step =
    [HOUR_MS, DAY_MS, 7 * DAY_MS].find((size) => span / size <= MAX_SERIES_POINTS) ?? 30 * DAY_MS;
  const counts = new Array<number>(Math.max(1, Math.ceil(span / step))).fill(0);
  for (const run of runs) {
    const i = Math.floor((run.ranAt.getTime() - from) / step);
    if (i >= 0 && i < counts.length) counts[i] = counts[i]! + 1;
  }
  return counts.map((value, i) => ({ label: new Date(from + i * step).toISOString(), value }));
}

export function inPeriod(run: RunFact, period: Period): boolean {
  return run.ranAt >= period.from && run.ranAt < period.to;
}

/** The window of the same length that ends where `period` starts. */
export function precedingPeriod(period: Period): Period {
  const span = period.to.getTime() - period.from.getTime();
  return { from: new Date(period.from.getTime() - span), to: period.from };
}
