import type { AgentSkillLink, Skill } from "@devdigest/shared";

/** One row of the Skills tab: a workspace skill + whether this agent uses it. */
export interface SkillRow {
  skill: Skill;
  enabled: boolean;
}

/**
 * Rows in prompt order: the agent's links first (their saved order and flag),
 * then every other workspace skill unticked, in list order.
 */
export function buildRows(skills: Skill[], links: AgentSkillLink[]): SkillRow[] {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const linked = [...links]
    .sort((a, b) => a.order - b.order)
    .filter((l) => byId.has(l.skill_id))
    .map((l) => ({ skill: byId.get(l.skill_id)!, enabled: l.enabled }));
  const seen = new Set(linked.map((r) => r.skill.id));
  const rest = skills.filter((s) => !seen.has(s.id)).map((skill) => ({ skill, enabled: false }));
  return [...linked, ...rest];
}

/** Move the row at `from` to index `to` (returns a new array). */
export function moveRow<T>(rows: T[], from: number, to: number): T[] {
  if (from === to || to < 0 || to >= rows.length) return rows;
  const next = [...rows];
  const [r] = next.splice(from, 1);
  next.splice(to, 0, r!);
  return next;
}

/** Payload for POST /agents/:id/skills — the full ordered set. */
export function toLinks(rows: SkillRow[]): { skill_id: string; enabled: boolean }[] {
  return rows.map((r) => ({ skill_id: r.skill.id, enabled: r.enabled }));
}

/** Rows that actually reach the prompt (ticked here AND enabled globally). */
export function activeCount(rows: SkillRow[]): number {
  return rows.filter((r) => r.enabled && r.skill.enabled).length;
}
