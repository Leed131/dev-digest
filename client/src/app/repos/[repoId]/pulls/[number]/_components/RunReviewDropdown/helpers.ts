/** Pure helpers for RunReviewDropdown's "Pick agents to run" block. */
import type { ReviewRecord } from "@devdigest/shared";

/**
 * Average LLM cost per agent, from this PR's past review runs.
 * Runs with an unknown cost are ignored; agents with no priced run are absent.
 */
export function avgCostByAgent(reviews: readonly ReviewRecord[]): Map<string, number> {
  const sums = new Map<string, { total: number; n: number }>();
  for (const r of reviews) {
    if (r.kind !== "review" || !r.agent_id || r.cost_usd == null) continue;
    const cur = sums.get(r.agent_id) ?? { total: 0, n: 0 };
    cur.total += r.cost_usd;
    cur.n += 1;
    sums.set(r.agent_id, cur);
  }
  const out = new Map<string, number>();
  for (const [id, { total, n }] of sums) out.set(id, total / n);
  return out;
}

/** Estimated cost of running the selected agents; null when none of them has an estimate. */
export function estimateSelectionCost(selected: readonly string[], avg: Map<string, number>): number | null {
  let total: number | null = null;
  for (const id of selected) {
    const c = avg.get(id);
    if (c != null) total = (total ?? 0) + c;
  }
  return total;
}

/** Toggle one id in a selection, keeping order of first selection. */
export function toggleId(selected: readonly string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
}
