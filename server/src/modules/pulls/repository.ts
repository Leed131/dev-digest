import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { PrDetail, PrMeta } from '@devdigest/shared';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { PullRow } from '../../db/rows.js';
import { toPullConflictUpdate, toPullInsert } from './helpers.js';

/**
 * F1 — pulls data-access layer. The ONLY place in the module that touches
 * `pull_requests`, `pr_files`, `pr_commits` (and reads the review/run/finding
 * aggregates for the PR list). Every query is scoped by `workspaceId`.
 */

export type { PullRow };
export type RepoRow = typeof t.repos.$inferSelect;
export type PrFileRow = typeof t.prFiles.$inferSelect;
export type PrCommitRow = typeof t.prCommits.$inferSelect;

export class PullsRepository {
  constructor(private db: Db) {}

  async getRepo(workspaceId: string, repoId: string): Promise<RepoRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row;
  }

  async getPull(workspaceId: string, prId: string): Promise<PullRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row;
  }

  /**
   * Upsert GitHub's PR list for a repo (unique repo_id+number → idempotent).
   * One transaction, so a failed row never leaves a half-synced list.
   */
  async upsertFromGitHub(workspaceId: string, repoId: string, pulls: readonly PrMeta[]): Promise<number> {
    if (pulls.length === 0) return 0;
    await this.db.transaction(async (tx) => {
      for (const pr of pulls) {
        await tx
          .insert(t.pullRequests)
          .values(toPullInsert(workspaceId, repoId, pr))
          .onConflictDoUpdate({
            target: [t.pullRequests.repoId, t.pullRequests.number],
            set: toPullConflictUpdate(pr),
          });
      }
    });
    return pulls.length;
  }

  async listForRepo(workspaceId: string, repoId: string): Promise<PullRow[]> {
    return this.db
      .select()
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.repoId, repoId)));
  }

  async updateDiffStats(
    workspaceId: string,
    prId: string,
    stats: { additions: number; deletions: number; filesCount: number },
  ): Promise<void> {
    await this.db
      .update(t.pullRequests)
      .set(stats)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
  }

  /** Review scores (kind='review') for the PRs, newest first. */
  async reviewScores(workspaceId: string, prIds: string[]): Promise<{ prId: string; score: number | null }[]> {
    if (prIds.length === 0) return [];
    return this.db
      .select({ prId: t.reviews.prId, score: t.reviews.score })
      .from(t.reviews)
      .where(
        and(
          eq(t.reviews.workspaceId, workspaceId),
          inArray(t.reviews.prId, prIds),
          eq(t.reviews.kind, 'review'),
        ),
      )
      .orderBy(desc(t.reviews.createdAt));
  }

  /** Usage of every COMPLETED run on the PRs (cost source for the list). */
  async doneRunUsage(workspaceId: string, prIds: string[]) {
    if (prIds.length === 0) return [];
    return this.db
      .select({
        prId: t.agentRuns.prId,
        model: t.agentRuns.model,
        tokensIn: t.agentRuns.tokensIn,
        tokensOut: t.agentRuns.tokensOut,
        costUsd: t.agentRuns.costUsd,
      })
      .from(t.agentRuns)
      .where(
        and(
          eq(t.agentRuns.workspaceId, workspaceId),
          inArray(t.agentRuns.prId, prIds),
          eq(t.agentRuns.status, 'done'),
        ),
      )
      .orderBy(desc(t.agentRuns.ranAt));
  }

  /** Severity of every non-dismissed finding on the PRs (all runs). */
  async openFindingSeverities(
    workspaceId: string,
    prIds: string[],
  ): Promise<{ prId: string; severity: string }[]> {
    if (prIds.length === 0) return [];
    return this.db
      .select({ prId: t.reviews.prId, severity: t.findings.severity })
      .from(t.findings)
      .innerJoin(t.reviews, eq(t.reviews.id, t.findings.reviewId))
      .where(
        and(
          eq(t.reviews.workspaceId, workspaceId),
          inArray(t.reviews.prId, prIds),
          isNull(t.findings.dismissedAt),
        ),
      );
  }

  /**
   * Replace a PR's files + commits and refresh its body/diff stats from a
   * GitHub detail fetch — ONE transaction, so a failed insert keeps the old
   * files/commits/row intact instead of leaving the PR half-replaced.
   */
  async replaceDetail(workspaceId: string, prId: string, detail: PrDetail): Promise<void> {
    await this.db.transaction(async (tx) => {
      // Tenancy guard inside the transaction: only touch a PR of this workspace.
      const [owned] = await tx
        .select({ id: t.pullRequests.id })
        .from(t.pullRequests)
        .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
      if (!owned) return;

      await tx.delete(t.prFiles).where(eq(t.prFiles.prId, prId));
      if (detail.files.length > 0) {
        await tx.insert(t.prFiles).values(
          detail.files.map((f) => ({
            prId,
            path: f.path,
            additions: f.additions,
            deletions: f.deletions,
            patch: f.patch ?? null,
          })),
        );
      }
      await tx.delete(t.prCommits).where(eq(t.prCommits.prId, prId));
      if (detail.commits.length > 0) {
        await tx.insert(t.prCommits).values(
          detail.commits.map((c) => ({
            prId,
            sha: c.sha,
            message: c.message,
            author: c.author,
            committedAt: c.committed_at ? new Date(c.committed_at) : null,
          })),
        );
      }
      await tx
        .update(t.pullRequests)
        .set({
          body: detail.body ?? null,
          // Diff stats aren't on GitHub's PR-list payload — backfill them from
          // the detail fetch so the Pull Requests list shows real size/files.
          additions: detail.additions,
          deletions: detail.deletions,
          filesCount: detail.files_count,
        })
        .where(eq(t.pullRequests.id, prId));
    });
  }

  /** Persisted files + commits of a PR the caller already resolved in its workspace. */
  async persistedDetail(prId: string): Promise<{ files: PrFileRow[]; commits: PrCommitRow[] }> {
    const files = await this.db.select().from(t.prFiles).where(eq(t.prFiles.prId, prId));
    const commits = await this.db.select().from(t.prCommits).where(eq(t.prCommits.prId, prId));
    return { files, commits };
  }
}
