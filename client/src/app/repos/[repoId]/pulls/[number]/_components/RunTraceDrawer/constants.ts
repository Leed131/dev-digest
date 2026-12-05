/** Constants for the Run Trace + Live Log drawer (A5). */

/** Drawer width (px). */
export const DRAWER_WIDTH = 720;

/** Live-log stream viewport height (px). */
export const LOG_HEIGHT = 420;

/** Tab keys (Trace / Live log). */
export const TABS = ["trace", "log"] as const;
export type TraceTab = (typeof TABS)[number];

/** Prompt-assembly block accent colours (by leg). */
export const PROMPT_COLORS = {
  system: "var(--text-muted)",
  skills: "var(--accent)",
  memory: "var(--warn)",
  repoMap: "var(--accent)",
  specs: "var(--text-secondary)",
  callers: "var(--warn)",
  intent: "var(--accent)",
  user: "var(--ok)",
} as const;

/** `specs_read` status chip colours (a plain read document gets no chip). */
export const SPEC_STATUS_COLORS = {
  truncated: { color: "var(--warn)", bg: "var(--warn-bg)" },
  unavailable: { color: "var(--crit)", bg: "var(--crit-bg)" },
  omitted: { color: "var(--text-secondary)", bg: "var(--bg-hover)" },
} as const;
