/** Eval Pipeline limits (spec: Non-functional → cost guard). */
export const EVAL_MAX_CASES_PER_RUN = 50;
/** A run still `running` after this long is considered interrupted (server restart). */
export const EVAL_STALE_RUN_MS = 30 * 60 * 1000;
/** How many finished suite runs feed the dashboard sparkline. */
export const EVAL_TREND_POINTS = 10;
/** How many recent runs the dashboard lists across all agents. */
export const EVAL_RECENT_RUNS = 12;
