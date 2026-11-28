import { OPEN_STATUSES, PULL_SORTS, type PrMeta, type PullSort } from "../../constants";

export interface PullsFilter {
  /** A review/merge status, or "all". */
  status: string;
  /** Free-text search over title and PR number (case-insensitive). */
  query: string;
  sort: PullSort;
}

/** Narrow an unknown ?sort= value to a known sort order (default: newest). */
export function parseSort(raw: string | null | undefined): PullSort {
  return (PULL_SORTS as readonly string[]).includes(raw ?? "") ? (raw as PullSort) : PULL_SORTS[0];
}

/** Rows shown in the PR list: status filter, then text filter, then sort by updated_at. */
export function filterPulls(pulls: readonly PrMeta[], { status, query, sort }: PullsFilter): PrMeta[] {
  const q = query.trim().toLowerCase();
  // Unparseable / missing timestamps sort as the epoch (oldest).
  const ts = (p: PrMeta) => Date.parse(p.updated_at ?? "") || 0;
  return pulls
    .filter((p) => status === "all" || p.status === status)
    .filter((p) => !q || p.title.toLowerCase().includes(q) || String(p.number).includes(q))
    .sort((a, b) => (sort === "oldest" ? ts(a) - ts(b) : ts(b) - ts(a)));
}

/** Header counts: open PRs (any derived review status) and those needing review. */
export function countPulls(pulls: readonly PrMeta[]): { open: number; needsReview: number } {
  return {
    open: pulls.filter((p) => OPEN_STATUSES.has(p.status)).length,
    needsReview: pulls.filter((p) => p.status === "needs_review").length,
  };
}
