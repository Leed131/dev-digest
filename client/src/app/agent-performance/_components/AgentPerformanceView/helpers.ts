import type { AgentPerfRow } from "@devdigest/shared";
import type { IconName } from "@devdigest/ui";
import { FALLBACK_COLORS, DELETED_LOOK, SPECIALTIES } from "./constants";

export type SortKey = "agent" | "runs" | "avgCost" | "avgDuration" | "accept" | "lastRun";
export interface Sort {
  key: SortKey;
  desc: boolean;
}

export interface AgentLook {
  icon: IconName;
  color: string;
}

function sortValue(row: AgentPerfRow, key: SortKey): number | string | null {
  switch (key) {
    case "agent":
      return row.agent_name.toLowerCase();
    case "runs":
      return row.runs;
    case "avgCost":
      return row.avg_cost_usd;
    case "avgDuration":
      return row.avg_latency_ms;
    case "accept":
      return row.accept_rate;
    case "lastRun":
      return row.last_run_at;
  }
}

/** 0 = ranked, 1 = small sample, 2 = no value, 3 = no runs. Groups keep this order in both directions. */
function sortGroup(row: AgentPerfRow, key: SortKey, minDecisions: number): number {
  if (key === "agent") return 0;
  if (row.runs === 0) return 3;
  if (sortValue(row, key) === null) return 2;
  return key === "accept" && row.decisions < minDecisions ? 1 : 0;
}

/**
 * Sort rows without letting missing values or small samples win: 1 accepted of
 * 1 decision is 100%, but it must not outrank 39 of 50.
 */
export function sortRows(rows: AgentPerfRow[], sort: Sort, minDecisions: number): AgentPerfRow[] {
  return [...rows].sort((a, b) => {
    const group = sortGroup(a, sort.key, minDecisions) - sortGroup(b, sort.key, minDecisions);
    if (group !== 0) return group;
    const va = sortValue(a, sort.key);
    const vb = sortValue(b, sort.key);
    if (va !== null && vb !== null && va !== vb) return (va < vb ? -1 : 1) * (sort.desc ? -1 : 1);
    return a.agent_name.localeCompare(b.agent_name);
  });
}

/** Clicking the active column flips it; a new column starts with its most useful direction. */
export function nextSort(current: Sort, key: SortKey): Sort {
  return current.key === key ? { key, desc: !current.desc } : { key, desc: key !== "agent" };
}

/** Icon + colour per agent (key = agent id, null = deleted agents); a colour repeats only when the palette runs out. */
export function agentLooks(rows: Pick<AgentPerfRow, "agent_id" | "agent_name">[]): Map<string | null, AgentLook> {
  const looks = new Map<string | null, AgentLook>();
  const used = new Set<string>();
  const agents = rows.filter((r) => r.agent_id !== null);

  for (const { agent_id, agent_name } of agents) {
    const specialty = SPECIALTIES.find((sp) => sp.match.test(agent_name) && !used.has(sp.color));
    if (!specialty) continue;
    used.add(specialty.color);
    looks.set(agent_id, { icon: specialty.icon, color: specialty.color });
  }
  let next = 0;
  const free = FALLBACK_COLORS.filter((c) => !used.has(c));
  for (const { agent_id, agent_name } of agents) {
    if (looks.has(agent_id)) continue;
    const icon = SPECIALTIES.find((sp) => sp.match.test(agent_name))?.icon ?? "Cpu";
    looks.set(agent_id, { icon, color: free[next % free.length]! });
    next += 1;
  }
  looks.set(null, DELETED_LOOK);
  return looks;
}
