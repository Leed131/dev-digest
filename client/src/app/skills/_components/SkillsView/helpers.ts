import type { Skill } from "@devdigest/shared";

/** Case-insensitive filter over name, description and type. */
export function filterSkills(skills: Skill[], q: string): Skill[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return skills;
  return skills.filter((s) => `${s.name} ${s.description} ${s.type}`.toLowerCase().includes(needle));
}
