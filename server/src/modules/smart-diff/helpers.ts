import type { SmartDiff, SmartDiffFile, SmartDiffRole } from '@devdigest/shared';
import { classifyFile } from './classify.js';
import { ROLE_ORDER } from './constants.js';

export interface ReviewWithFindings {
  id: string;
  agentId: string | null;
  createdAt: Date;
  findings: Array<{ file: string; startLine: number; dismissedAt: Date | null }>;
}

export interface PrFileStat {
  path: string;
  additions: number;
  deletions: number;
}

/** Newest review per agent (a null agent is its own bucket per review).
 * Mirrored by client `DiffTab/helpers.ts` `latestFindings`; keep both in sync. */
export function latestReviewsPerAgent<T extends { id: string; agentId: string | null; createdAt: Date }>(
  reviews: T[],
): T[] {
  const best = new Map<string, T>();
  for (const r of reviews) {
    const key = r.agentId ?? `review:${r.id}`;
    const cur = best.get(key);
    if (!cur || r.createdAt.getTime() > cur.createdAt.getTime()) best.set(key, r);
  }
  return [...best.values()];
}

/** Build the SmartDiff response: non-empty groups in fixed role order. */
export function buildSmartDiff(files: PrFileStat[], reviews: ReviewWithFindings[]): SmartDiff {
  const lines = new Map<string, Set<number>>();
  for (const r of latestReviewsPerAgent(reviews)) {
    for (const f of r.findings) {
      if (f.dismissedAt) continue;
      const set = lines.get(f.file) ?? new Set<number>();
      set.add(f.startLine);
      lines.set(f.file, set);
    }
  }
  const byRole = new Map<SmartDiffRole, SmartDiffFile[]>();
  for (const f of files) {
    const role = classifyFile(f.path);
    const list = byRole.get(role) ?? [];
    list.push({
      path: f.path,
      additions: f.additions,
      deletions: f.deletions,
      finding_lines: [...(lines.get(f.path) ?? [])].sort((a, b) => a - b),
    });
    byRole.set(role, list);
  }
  return {
    groups: ROLE_ORDER.filter((role) => byRole.has(role)).map((role) => ({ role, files: byRole.get(role)! })),
    split_suggestion: {
      too_big: false,
      total_lines: files.reduce((n, f) => n + f.additions + f.deletions, 0),
      proposed_splits: [],
    },
  };
}
