import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { PullRow } from '../../db/rows.js';

export type IntentRow = typeof t.prIntent.$inferSelect;

export interface IntentWrite {
  headSha: string;
  intent: string;
  inScope: string[];
  outOfScope: string[];
  confidence: number;
  sources: unknown[];
  missingContext: string[];
  provider: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number | null;
}

/**
 * Intent data-access. Owns `pr_intent`. The table has no workspace column, so
 * every query reaches it through `pull_requests.workspace_id`.
 */
export class IntentRepository {
  constructor(private db: Db) {}

  async getPull(workspaceId: string, prId: string): Promise<PullRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row;
  }

  async getRepo(workspaceId: string, repoId: string): Promise<typeof t.repos.$inferSelect | undefined> {
    const [row] = await this.db
      .select()
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row;
  }

  async get(workspaceId: string, prId: string): Promise<IntentRow | undefined> {
    const [row] = await this.db
      .select({ intent: t.prIntent })
      .from(t.prIntent)
      .innerJoin(t.pullRequests, eq(t.pullRequests.id, t.prIntent.prId))
      .where(and(eq(t.prIntent.prId, prId), eq(t.pullRequests.workspaceId, workspaceId)));
    return row?.intent;
  }

  /** One row per PR: insert, or replace the previous head's intent. */
  async upsert(workspaceId: string, prId: string, v: IntentWrite): Promise<IntentRow> {
    return this.db.transaction(async (tx) => {
      const [owned] = await tx
        .select({ id: t.pullRequests.id })
        .from(t.pullRequests)
        .where(and(eq(t.pullRequests.id, prId), eq(t.pullRequests.workspaceId, workspaceId)));
      if (!owned) throw new Error('Pull request not found in workspace');
      const stamp = new Date();
      const values = { ...v, createdAt: stamp, updatedAt: stamp };
      const [row] = await tx
        .insert(t.prIntent)
        .values({ prId, ...values })
        .onConflictDoUpdate({ target: t.prIntent.prId, set: values })
        .returning();
      return row!;
    });
  }
}
