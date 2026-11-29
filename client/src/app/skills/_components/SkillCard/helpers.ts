/** Pure helpers for SkillCard. */

/** 0..1 ratio → whole percent for the card stats; missing → 0. */
export function percent(ratio: number | null | undefined): number {
  if (ratio == null || !Number.isFinite(ratio)) return 0;
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100);
}
