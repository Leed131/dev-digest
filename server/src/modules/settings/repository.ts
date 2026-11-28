import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { SettingsRow } from './helpers.js';

/**
 * F1 — settings data-access. The ONLY place touching the `settings` table
 * (non-secret key/value prefs). Every query is scoped by `workspaceId`.
 */
export class SettingsRepository {
  constructor(private db: Db) {}

  /** All key/value rows of the workspace. */
  async list(workspaceId: string): Promise<SettingsRow[]> {
    return this.db
      .select({ key: t.settings.key, value: t.settings.value })
      .from(t.settings)
      .where(eq(t.settings.workspaceId, workspaceId));
  }

  /**
   * Upsert several prefs (unique workspace+user+key) in ONE transaction, so a
   * failing key never leaves a partially-applied PUT /settings.
   */
  async upsertMany(
    workspaceId: string,
    userId: string,
    entries: readonly [key: string, value: unknown][],
  ): Promise<void> {
    if (entries.length === 0) return;
    await this.db.transaction(async (tx) => {
      for (const [key, value] of entries) {
        await tx
          .insert(t.settings)
          .values({ workspaceId, userId, key, value })
          .onConflictDoUpdate({
            target: [t.settings.workspaceId, t.settings.userId, t.settings.key],
            set: { value },
          });
      }
    });
  }
}
