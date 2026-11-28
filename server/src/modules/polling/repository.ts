import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

/** F1 — polling data-access: only the repo's `last_polled_at` bump. */
export class PollingRepository {
  constructor(private db: Db) {}

  async touchPolled(workspaceId: string, repoId: string, at: Date = new Date()): Promise<void> {
    await this.db
      .update(t.repos)
      .set({ lastPolledAt: at })
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
  }
}
