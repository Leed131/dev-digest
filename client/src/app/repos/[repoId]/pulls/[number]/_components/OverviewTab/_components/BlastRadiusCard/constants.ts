/** Icon (from `@devdigest/ui`) shown before each stat in the stats row. */
export const STAT_ICONS = {
  symbols: "Code",
  callers: "CornerDownRight",
  endpoints: "Globe",
  crons: "Clock",
} as const;

/** Colour of a non-zero stat (null = neutral). */
export const STAT_TONES: Record<keyof typeof STAT_ICONS, string | null> = {
  symbols: null,
  callers: null,
  endpoints: "var(--accent-text)",
  crons: "var(--warn)",
};
