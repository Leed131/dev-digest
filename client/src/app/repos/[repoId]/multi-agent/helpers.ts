/* Pure helpers for the Multi-Agent Review page (no React, no I/O). */
import type { AgentColumn, RunEstimate } from "@devdigest/shared";
import { NEW_RUN_PARAM } from "./constants";

export interface EstimateTotals {
  /** Max of the selected agents' average durations (seconds, rounded). */
  seconds: number;
  /** Sum of the selected agents' average costs (USD). */
  cost: number;
  /** Selected agents without an estimate. */
  withoutHistory: number;
}

/**
 * Estimate line for a selection: T = max avg duration, C = sum avg cost, over
 * the selected agents that HAVE an estimate. Null when none of them do (or
 * nothing is selected) → "No estimate yet".
 */
export function estimateTotals(selectedIds: string[], estimates: RunEstimate[]): EstimateTotals | null {
  const byAgent = new Map(estimates.map((e) => [e.agent_id, e]));
  let maxMs: number | null = null;
  let cost = 0;
  let withoutHistory = 0;
  for (const id of selectedIds) {
    const e = byAgent.get(id);
    if (!e || e.avg_duration_ms == null) {
      withoutHistory += 1;
      continue;
    }
    maxMs = Math.max(maxMs ?? 0, e.avg_duration_ms);
    cost += e.avg_cost_usd ?? 0;
  }
  if (maxMs === null) return null;
  return { seconds: Math.round(maxMs / 1000), cost, withoutHistory };
}

/** Milliseconds → whole seconds (display). */
export function toSeconds(ms: number): number {
  return Math.round(ms / 1000);
}

/** USD → "0.012" style string (3 decimals; 4 below a tenth of a cent). */
export function formatCost(usd: number): string {
  return usd > 0 && usd < 0.001 ? usd.toFixed(4) : usd.toFixed(3);
}

export type ColumnStatusKey = "queued" | "running" | "done" | "failed" | "cancelled";

/**
 * Text status of a column. "Queued" is derived client-side: the server says
 * running but no live event has arrived for that run yet.
 */
export function columnStatusKey(column: Pick<AgentColumn, "status">, liveEventCount: number): ColumnStatusKey {
  if (column.status === "running") return liveEventCount > 0 ? "running" : "queued";
  return column.status;
}

/** Whole seconds elapsed since an ISO timestamp (never negative). */
export function elapsedSeconds(sinceIso: string, now: number): number {
  const t = Date.parse(sinceIso);
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((now - t) / 1000));
}

/**
 * Configure-step URL query ("Start new review"), pre-filled with a PR and
 * agents. Always carries new=1 so the page shows Configure instead of the
 * repo's latest run.
 */
export function configureQuery(prId: string | null, agentIds: string[]): string {
  const sp = new URLSearchParams();
  sp.set(NEW_RUN_PARAM, "1");
  if (prId) sp.set("pr", prId);
  if (agentIds.length > 0) sp.set("agents", agentIds.join(","));
  return sp.toString();
}

/** Results URL of one multi-agent run. */
export function runHref(repoId: string, runId: string): string {
  return `/repos/${repoId}/multi-agent?run=${encodeURIComponent(runId)}`;
}
