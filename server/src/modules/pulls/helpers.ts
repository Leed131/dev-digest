import type {
  CreateReviewCommentInput,
  PrCommentInput,
  PrDetail,
  PrMeta,
} from '@devdigest/shared';
import type { PullRow } from '../../db/rows.js';
import type * as t from '../../db/schema.js';
import { deriveReviewStatus } from './status.js';

/**
 * Pure transforms for the pulls module: GitHub payload → insert values, DB
 * rows → snake_case DTOs. No I/O; the service composes them.
 */

export type PullInsert = typeof t.pullRequests.$inferInsert;
type PrFileRow = typeof t.prFiles.$inferSelect;
type PrCommitRow = typeof t.prCommits.$inferSelect;

const toDate = (iso: string | null | undefined): Date | null => (iso ? new Date(iso) : null);

/**
 * Insert values for one PR from GitHub's list payload. The single source for
 * both the PR list sync and the manual poll, so the two paths always write the
 * same row (including `opened_at`).
 */
export function toPullInsert(workspaceId: string, repoId: string, pr: PrMeta): PullInsert {
  return {
    workspaceId,
    repoId,
    number: pr.number,
    title: pr.title,
    author: pr.author,
    branch: pr.branch,
    base: pr.base,
    headSha: pr.head_sha,
    additions: pr.additions,
    deletions: pr.deletions,
    filesCount: pr.files_count,
    status: pr.status,
    openedAt: toDate(pr.opened_at),
    updatedAt: toDate(pr.updated_at),
  };
}

/**
 * Columns refreshed when an already-imported PR is synced again. Diff stats
 * and `opened_at` are deliberately left alone (the list payload has zeroed
 * stats; the detail fetch backfills them).
 */
export function toPullConflictUpdate(pr: PrMeta): Partial<PullInsert> {
  return {
    title: pr.title,
    headSha: pr.head_sha,
    status: pr.status,
    updatedAt: toDate(pr.updated_at),
  };
}

/** GitHub's PR-list payload has no diff stats, so fresh imports land zeroed. */
export function needsDiffStats(row: Pick<PullRow, 'additions' | 'deletions' | 'filesCount'>): boolean {
  return row.additions === 0 && row.deletions === 0 && row.filesCount === 0;
}

/** Newest-first review rows → the latest review score per PR. */
export function latestScoreByPr(
  rowsNewestFirst: readonly { prId: string; score: number | null }[],
): Map<string, { score: number | null }> {
  const out = new Map<string, { score: number | null }>();
  for (const rv of rowsNewestFirst) {
    if (!out.has(rv.prId)) out.set(rv.prId, { score: rv.score });
  }
  return out;
}

/** One PR-list row DTO (snake_case) with its derived review status and aggregates. */
export function toPrListDto(
  r: PullRow,
  agg: {
    review: { score: number | null } | undefined;
    totalCostUsd: number | null | undefined;
    findings: Record<string, number> | undefined;
    now: number;
  },
): PrMeta {
  return {
    id: r.id,
    number: r.number,
    title: r.title,
    author: r.author,
    branch: r.branch,
    base: r.base,
    head_sha: r.headSha,
    additions: r.additions,
    deletions: r.deletions,
    files_count: r.filesCount,
    status: deriveReviewStatus({
      ghStatus: r.status,
      lastReviewedSha: r.lastReviewedSha,
      headSha: r.headSha,
      updatedAt: r.updatedAt,
      now: agg.now,
    }),
    opened_at: r.openedAt?.toISOString() ?? null,
    updated_at: r.updatedAt?.toISOString() ?? null,
    score: agg.review ? agg.review.score : null,
    total_cost_usd: agg.totalCostUsd ?? null,
    findings: agg.findings ?? null,
  };
}

/** PR detail served from the persisted rows (offline / no token path). */
export function toPersistedDetailDto(
  pr: PullRow,
  files: readonly PrFileRow[],
  commits: readonly PrCommitRow[],
): PrDetail {
  return {
    id: pr.id,
    number: pr.number,
    title: pr.title,
    author: pr.author,
    branch: pr.branch,
    base: pr.base,
    head_sha: pr.headSha,
    additions: pr.additions,
    deletions: pr.deletions,
    files_count: pr.filesCount,
    status: pr.status as PrDetail['status'],
    opened_at: pr.openedAt?.toISOString() ?? null,
    updated_at: pr.updatedAt?.toISOString() ?? null,
    body: pr.body ?? null,
    files: files.map((f) => ({
      path: f.path,
      additions: f.additions,
      deletions: f.deletions,
      patch: f.patch ?? null,
    })),
    commits: commits.map((c) => ({
      sha: c.sha,
      message: c.message,
      author: c.author,
      committed_at: c.committedAt?.toISOString() ?? null,
    })),
  };
}

/** Validated comment body → the GitHub port input, pinned to the PR head. */
export function toReviewCommentInput(headSha: string, input: PrCommentInput): CreateReviewCommentInput {
  return {
    commitId: headSha,
    path: input.path,
    line: input.line,
    ...(input.side ? { side: input.side } : {}),
    body: input.body,
    ...(input.in_reply_to != null ? { inReplyTo: input.in_reply_to } : {}),
  };
}
