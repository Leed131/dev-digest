import type { CommitPull, PrHistory, PrHistoryItem } from '@devdigest/shared';
import { MAX_PRS, NOTE_PATHS } from './constants.js';

/** "Touched: a.ts, b.ts, c.ts, +2 more" — built from paths only, no model. */
export function buildNotes(paths: string[]): string {
  const shown = paths.slice(0, NOTE_PATHS).join(', ');
  const more = paths.length - NOTE_PATHS;
  return `Touched: ${shown}${more > 0 ? `, +${more} more` : ''}`;
}

export interface HistoryInput {
  /** PR number of the PR being viewed; it never lists itself. */
  currentNumber: number;
  /** commit sha → changed files (of the current PR) that the commit touched. */
  filesByCommit: Map<string, string[]>;
  /** commit sha → PRs associated with that commit. */
  pullsByCommit: Map<string, CommitPull[]>;
  cap?: number;
}

/**
 * Pure mapper: commits → merged PRs. Drops the current PR and unmerged PRs,
 * dedupes by PR number (unioning the overlapping files), sorts by merge date
 * (newest first, then PR number) and caps the list.
 */
export function buildHistory(input: HistoryInput): PrHistory {
  const byNumber = new Map<number, { pr: CommitPull; files: Set<string> }>();
  for (const [sha, pulls] of input.pullsByCommit) {
    const files = input.filesByCommit.get(sha) ?? [];
    for (const pr of pulls) {
      if (pr.number === input.currentNumber || !pr.merged_at) continue;
      const entry = byNumber.get(pr.number) ?? { pr, files: new Set<string>() };
      for (const f of files) entry.files.add(f);
      byNumber.set(pr.number, entry);
    }
  }
  const history: PrHistoryItem[] = [...byNumber.values()]
    .map(({ pr, files }) => {
      const overlap = [...files].sort();
      return {
        pr_number: pr.number,
        title: pr.title,
        merged_at: pr.merged_at as string,
        author: pr.author,
        files_overlap: overlap,
        notes: buildNotes(overlap),
      };
    })
    .sort((a, b) => b.merged_at.localeCompare(a.merged_at) || b.pr_number - a.pr_number)
    .slice(0, input.cap ?? MAX_PRS);
  return { history };
}

/**
 * Run `fn` over `items` with at most `limit` calls in flight. A rejected call
 * yields `[]` for that item (best-effort, like the rest of the history).
 */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R[]>,
): Promise<R[][]> {
  const out: R[][] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i] as T);
      } catch {
        out[i] = [];
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
