/* Test data for the Agent Performance view. */
import type { AgentPerf, AgentPerfRow } from "@devdigest/shared";

export function perfRow(name: string, over: Partial<AgentPerfRow> = {}): AgentPerfRow {
  return {
    agent_id: name,
    agent_name: name,
    provider: "openai",
    model: "gpt-4.1",
    runs: 10,
    unsuccessful_runs: 0,
    findings_total: 12,
    accepted: 6,
    dismissed: 4,
    pending: 2,
    findings_without_details: 0,
    decisions: 10,
    accept_rate: 0.6,
    dismiss_rate: 0.4,
    avg_findings_per_run: 1.2,
    total_cost_usd: 0.4,
    runs_without_cost: 0,
    avg_cost_usd: 0.04,
    avg_latency_ms: 6200,
    last_run_at: "2026-12-24T10:00:00.000Z",
    findings_by_severity: { CRITICAL: 3, WARNING: 5, SUGGESTION: 4 },
    cost_by_model: [{ key: "gpt-4.1", label: "gpt-4.1", value: 0.4, runs: 10 }],
    prev_accept_rate: null,
    ...over,
  };
}

export function perf(over: Partial<AgentPerf> = {}): AgentPerf {
  return {
    period: { from: "2026-11-24T12:00:00.000Z", to: "2026-12-24T12:00:00.000Z" },
    min_decisions: 5,
    cost_source: "devdigest_estimate",
    has_runs_outside_period: false,
    summary: {
      runs: 0,
      total_cost_usd: null,
      runs_without_cost: 0,
      prev_total_cost_usd: null,
      avg_accept_rate: null,
      decisions: 0,
      most_active_agent: null,
    },
    runs_series: [],
    agents: [],
    cost_by_agent: [],
    cost_by_model: [],
    ...over,
  };
}
