/** Constants for the pulls module. */

/**
 * Max PRs whose zeroed diff stats are backfilled per `GET /repos/:id/pulls`
 * (each backfill is one GitHub detail fetch); later refetches pick up the rest.
 */
export const BACKFILL_LIMIT = 10;
