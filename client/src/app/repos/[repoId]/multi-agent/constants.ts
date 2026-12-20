/** Constants for the Multi-Agent Review page. */

/** Max agents in one multi-agent run (server enforces the same cap). */
export const MAX_AGENTS = 8;

/** Minimum column width (px) once Columns mode scrolls horizontally. */
export const MIN_COL_PX = 220;

/** Columns mode scrolls horizontally when there are MORE than this many columns. */
export const COLUMNS_SCROLL_AFTER = 5;

/** Results view modes. */
export const VIEW_MODES = ["columns", "tabs"] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

/** Query param (=1) that forces the Configure step even when the repo has runs. */
export const NEW_RUN_PARAM = "new";

/** Recent multi-agent runs shown in the results header switcher. */
export const RECENT_RUNS_LIMIT = 10;
