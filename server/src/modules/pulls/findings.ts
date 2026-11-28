/**
 * PR list FINDINGS column: pure helper that groups persisted findings into
 * per-severity counts for each PR row.
 */

/** The slice of a `findings` row (joined to its review) needed for the counts. */
export interface PrFindingRow {
  prId: string;
  severity: string;
}

/**
 * Finding counts keyed by severity, per PR. Callers pass only non-dismissed
 * findings of every run on the PR; PRs without findings are absent.
 */
export function findingCountsByPr(rows: readonly PrFindingRow[]): Map<string, Record<string, number>> {
  const out = new Map<string, Record<string, number>>();
  for (const { prId, severity } of rows) {
    const counts = out.get(prId) ?? {};
    counts[severity] = (counts[severity] ?? 0) + 1;
    out.set(prId, counts);
  }
  return out;
}
