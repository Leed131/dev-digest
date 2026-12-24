/** Agent performance module constants (shared by Stats and Agent Performance). */

/** Default reporting window when the request names none. */
export const DEFAULT_PERIOD_DAYS = 30;

/** Longest window a request may ask for. */
export const MAX_PERIOD_DAYS = 366;

/** Fewer accept/dismiss decisions than this = a small sample, not ranked by accept rate. */
export const MIN_DECISIONS = 5;

/** Number of recent successful runs in the findings-per-run trend. */
export const TREND_WINDOW = 12;

/** Upper bound of points in the runs-over-time series. */
export const MAX_SERIES_POINTS = 62;

/** Row name that collects runs whose agent was deleted. */
export const DELETED_AGENTS_NAME = 'Deleted agents';

/** Model label of runs that stored no model. */
export const UNKNOWN_MODEL_NAME = 'Unknown model';

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;
