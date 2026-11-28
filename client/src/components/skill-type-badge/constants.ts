import type { SkillType } from "@devdigest/shared";

/** Type → chip colors (matches the design: rubric blue, convention green, security red, custom grey). */
export const SKILL_TYPE_COLORS: Record<SkillType, { color: string; bg: string }> = {
  rubric: { color: "var(--accent)", bg: "var(--accent-bg)" },
  convention: { color: "var(--ok)", bg: "var(--ok-bg)" },
  security: { color: "var(--crit)", bg: "var(--crit-bg)" },
  custom: { color: "var(--text-secondary)", bg: "var(--bg-hover)" },
};

export const SKILL_TYPES: readonly SkillType[] = ["rubric", "convention", "security", "custom"];
