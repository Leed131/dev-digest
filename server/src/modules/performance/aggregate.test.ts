import { describe, expect, it } from 'vitest';
import { aggregateRuns, findingsTrend, precedingPeriod, runsSeries, type RunFact } from './aggregate.js';
import { DAY_MS, HOUR_MS, MAX_SERIES_POINTS } from './constants.js';

const NOW = new Date('2026-12-24T12:00:00.000Z');
let n = 0;

function run(over: Partial<Omit<RunFact, 'findings'>> & { findings?: Partial<RunFact['findings']> } = {}): RunFact {
  const { findings, ...rest } = over;
  return {
    runId: `run-${(n += 1)}`,
    agentId: 'a1',
    ranAt: NOW,
    model: 'gpt-4.1',
    status: 'done',
    durationMs: 1000,
    costUsd: 0.01,
    findingsCount: 0,
    ...rest,
    findings: { total: 0, accepted: 0, dismissed: 0, critical: 0, warning: 0, suggestion: 0, ...findings },
  };
}

describe('aggregateRuns', () => {
  it('returns nulls, not zeros, for metrics without data', () => {
    expect(aggregateRuns([])).toMatchObject({
      runs: 0,
      decisions: 0,
      accept_rate: null,
      dismiss_rate: null,
      total_cost_usd: null,
      avg_cost_usd: null,
      avg_latency_ms: null,
      last_run_at: null,
      cost_by_model: [],
    });
  });

  it('uses only decided findings as the accept-rate denominator', () => {
    const m = aggregateRuns([
      run({ findings: { total: 6, accepted: 3, dismissed: 1 } }),
      run({ findings: { total: 2, accepted: 0, dismissed: 0 } }),
    ]);
    expect(m).toMatchObject({ accepted: 3, dismissed: 1, pending: 4, decisions: 4, accept_rate: 0.75 });
  });

  it('counts failed runs but keeps them out of duration and reports their missing cost', () => {
    const m = aggregateRuns([
      run({ durationMs: 4000, costUsd: 0.02 }),
      run({ durationMs: 6000, costUsd: 0.04 }),
      run({ status: 'failed', durationMs: 10, costUsd: null }),
    ]);
    expect(m).toMatchObject({ runs: 3, unsuccessful_runs: 1, avg_latency_ms: 5000, runs_without_cost: 1 });
    expect(m.total_cost_usd).toBeCloseTo(0.06, 10);
    expect(m.avg_cost_usd).toBeCloseTo(0.03, 10);
  });

  it('reports findings of CI runs, which have a count but no stored rows', () => {
    const m = aggregateRuns([run({ findingsCount: 5 }), run({ findingsCount: 1, findings: { total: 1 } })]);
    expect(m).toMatchObject({ findings_total: 1, findings_without_details: 5, avg_findings_per_run: 3 });
  });

  it('keeps a recorded zero cost apart from a missing cost', () => {
    expect(aggregateRuns([run({ costUsd: 0 })])).toMatchObject({ total_cost_usd: 0, runs_without_cost: 0 });
  });

  it('splits cost by the model each run used, and the split adds up to the total', () => {
    const m = aggregateRuns([
      run({ model: 'gpt-4.1', costUsd: 0.1 }),
      run({ model: 'gpt-4o', costUsd: 0.25 }),
      run({ model: 'gpt-4.1', costUsd: 0.05 }),
      run({ model: null, costUsd: 0.01 }),
    ]);
    expect(m.cost_by_model.map((s) => [s.key, s.runs])).toEqual([['gpt-4o', 1], ['gpt-4.1', 2], [null, 1]]);
    expect(m.cost_by_model.reduce((acc, s) => acc + s.value, 0)).toBeCloseTo(m.total_cost_usd!, 10);
  });
});

describe('runsSeries', () => {
  it('places every run in exactly one bucket', () => {
    const period = { from: new Date(NOW.getTime() - DAY_MS), to: NOW };
    const series = runsSeries(
      [run({ ranAt: period.from }), run({ ranAt: new Date(NOW.getTime() - 1) }), run({ ranAt: new Date(NOW.getTime() - HOUR_MS / 2) })],
      period,
    );
    expect(series).toHaveLength(24);
    expect(series[0]!.value).toBe(1);
    expect(series[23]!.value).toBe(2);
  });

  it.each([1, 30, 366])('stays readable for %i days', (days) => {
    const series = runsSeries([], { from: new Date(NOW.getTime() - days * DAY_MS), to: NOW });
    expect(series.length).toBeLessThanOrEqual(MAX_SERIES_POINTS);
  });
});

it('findingsTrend skips unsuccessful runs', () => {
  const trend = findingsTrend([run({ findingsCount: 2 }), run({ status: 'failed' }), run({ findingsCount: 5 })]);
  expect(trend.map((p) => p.value)).toEqual([2, 5]);
});

it('precedingPeriod has the same length and ends where the period starts', () => {
  const period = { from: new Date(NOW.getTime() - 3 * DAY_MS), to: NOW };
  const prev = precedingPeriod(period);
  expect(prev.to).toEqual(period.from);
  expect(prev.to.getTime() - prev.from.getTime()).toBe(3 * DAY_MS);
});
