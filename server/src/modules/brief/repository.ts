import { and, desc, eq, isNotNull } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { PullRow } from '../../db/rows.js';

export type BriefRepoRow = typeof t.repos.$inferSelect;

/**
 * Brief data-access. Owns `pr_brief` (one jsonb document per PR). The table has
 * no workspace column, so every query reaches it through
 * `pull_requests.workspace_id` (same precedent as `pr_intent`).
 */
export class BriefRepository {
  constructor(private db: Db) {}

  async getPull(workspaceId: string, prId: string): Promise<PullRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row;
  }

  async getRepo(workspaceId: string, repoId: string): Promise<BriefRepoRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row;
  }

  /** Stored document of the PR, or undefined (also for a foreign workspace). */
  async getJson(workspaceId: string, prId: string): Promise<unknown | undefined> {
    const [row] = await this.db
      .select({ json: t.prBrief.json })
      .from(t.prBrief)
      .innerJoin(t.pullRequests, eq(t.pullRequests.id, t.prBrief.prId))
      .where(and(eq(t.prBrief.prId, prId), eq(t.pullRequests.workspaceId, workspaceId)));
    return row?.json;
  }

  /** One row per PR: insert, or replace the previous brief. Fails for a PR outside the workspace. */
  async upsert(workspaceId: string, prId: string, json: unknown): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [owned] = await tx
        .select({ id: t.pullRequests.id })
        .from(t.pullRequests)
        .where(and(eq(t.pullRequests.id, prId), eq(t.pullRequests.workspaceId, workspaceId)));
      if (!owned) throw new Error('Pull request not found in workspace');
      await tx
        .insert(t.prBrief)
        .values({ prId, json })
        .onConflictDoUpdate({ target: t.prBrief.prId, set: { json } });
    });
  }

  /**
   * Agents that have a finished (`done`) run on this PR, most recently run
   * first; one id per agent (AC-26). Deleted agents (null id) are skipped.
   */
  async latestDoneRunAgentIds(workspaceId: string, prId: string): Promise<string[]> {
    const rows = await this.db
      .select({ agentId: t.agentRuns.agentId })
      .from(t.agentRuns)
      .where(
        and(
          eq(t.agentRuns.workspaceId, workspaceId),
          eq(t.agentRuns.prId, prId),
          eq(t.agentRuns.status, 'done'),
          isNotNull(t.agentRuns.agentId),
        ),
      )
      .orderBy(desc(t.agentRuns.ranAt));
    return [...new Set(rows.map((r) => r.agentId!))];
  }

  /** Enabled agents of the workspace (fallback when the PR has no finished run). */
  async enabledAgentIds(workspaceId: string): Promise<string[]> {
    const rows = await this.db
      .select({ id: t.agents.id })
      .from(t.agents)
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.enabled, true)))
      .orderBy(t.agents.createdAt);
    return rows.map((r) => r.id);
  }
}
