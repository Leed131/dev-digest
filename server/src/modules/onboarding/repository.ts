import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

export interface OnboardingRepoRow {
  id: string;
  fullName: string;
}

/**
 * Onboarding data-access. Owns the `onboarding` table (one jsonb document per
 * repo). The table has no workspace column, so every query reaches it through
 * `repos.workspace_id`.
 */
export class OnboardingRepository {
  constructor(private db: Db) {}

  async getRepo(workspaceId: string, repoId: string): Promise<OnboardingRepoRow | undefined> {
    const [row] = await this.db
      .select({ id: t.repos.id, fullName: t.repos.fullName })
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row;
  }

  /** Stored document for the repo, or undefined (also for a foreign workspace). */
  async getJson(workspaceId: string, repoId: string): Promise<unknown | undefined> {
    const [row] = await this.db
      .select({ json: t.onboarding.json })
      .from(t.onboarding)
      .innerJoin(t.repos, eq(t.repos.id, t.onboarding.repoId))
      .where(and(eq(t.onboarding.repoId, repoId), eq(t.repos.workspaceId, workspaceId)));
    return row?.json;
  }

  /** One row per repo: insert, or replace the previous tour. */
  async upsert(workspaceId: string, repoId: string, json: unknown): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [owned] = await tx
        .select({ id: t.repos.id })
        .from(t.repos)
        .where(and(eq(t.repos.id, repoId), eq(t.repos.workspaceId, workspaceId)));
      if (!owned) throw new Error('Repo not found in workspace');
      const values = { json, generatedAt: new Date() };
      await tx
        .insert(t.onboarding)
        .values({ repoId, ...values })
        .onConflictDoUpdate({ target: t.onboarding.repoId, set: values });
    });
  }
}
