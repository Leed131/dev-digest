import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { SkillSource, SkillType } from '@devdigest/shared';
import type { SkillRow } from '../../db/rows.js';
import { ratio, type SkillUsage } from './helpers.js';

export type { SkillRow };

/**
 * Skills data-access. Owns `skills` and `skill_versions`; reads `agent_skills`
 * only to count usage (the agents module owns linking). Workspace-scoped.
 */

export interface InsertSkill {
  workspaceId: string;
  name: string;
  description: string;
  type: SkillType;
  source: SkillSource;
  body: string;
  enabled: boolean;
  evidenceFiles?: string[] | null;
}

export interface UpdateSkill {
  name?: string;
  description?: string;
  type?: SkillType;
  body?: string;
  enabled?: boolean;
}

export class SkillsRepository {
  constructor(private db: Db) {}

  async list(workspaceId: string): Promise<SkillRow[]> {
    return this.db
      .select()
      .from(t.skills)
      .where(eq(t.skills.workspaceId, workspaceId))
      .orderBy(asc(t.skills.createdAt));
  }

  async getById(workspaceId: string, id: string): Promise<SkillRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, id)));
    return row;
  }

  /** Number of agents that have each skill attached AND enabled. */
  async agentCounts(workspaceId: string): Promise<Map<string, number>> {
    const rows = await this.db
      .select({ skillId: t.agentSkills.skillId, n: sql<number>`count(*)::int` })
      .from(t.agentSkills)
      .innerJoin(t.skills, eq(t.agentSkills.skillId, t.skills.id))
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.agentSkills.enabled, true)))
      .groupBy(t.agentSkills.skillId);
    return new Map(rows.map((r) => [r.skillId, Number(r.n)]));
  }

  /**
   * Per-skill usage from completed review runs. A run "pulled" a skill when
   * its trace lists it in `config.skills`; accept rate is accepted findings /
   * all findings of those runs. Skills never pulled are absent (→ 0%).
   */
  async usage(workspaceId: string): Promise<Map<string, SkillUsage>> {
    const [{ total } = { total: 0 }] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(t.agentRuns)
      .innerJoin(t.runTraces, eq(t.runTraces.runId, t.agentRuns.id))
      .where(and(eq(t.agentRuns.workspaceId, workspaceId), eq(t.agentRuns.status, 'done')));

    const rows = await this.db.execute<{
      skill_id: string;
      runs: number;
      findings: number;
      accepted: number;
    }>(sql`
      with pulled as (
        select distinct r.id as run_id, s.elem->>'id' as skill_id
        from ${t.agentRuns} r
        join ${t.runTraces} tr on tr.run_id = r.id
        cross join lateral jsonb_array_elements(
          coalesce(tr.trace->'config'->'skills', '[]'::jsonb)
        ) as s(elem)
        where r.workspace_id = ${workspaceId} and r.status = 'done'
      )
      select p.skill_id,
             count(distinct p.run_id)::int as runs,
             count(f.id)::int as findings,
             count(f.accepted_at)::int as accepted
      from pulled p
      left join ${t.reviews} rv on rv.run_id = p.run_id
      left join ${t.findings} f on f.review_id = rv.id
      group by p.skill_id
    `);

    const out = new Map<string, SkillUsage>();
    // postgres-js: execute() resolves to the row array itself.
    for (const r of rows) {
      out.set(r.skill_id, {
        pullFreq: ratio(Number(r.runs), Number(total)),
        acceptRate: ratio(Number(r.accepted), Number(r.findings)),
      });
    }
    return out;
  }

  /** Insert a skill and its version-1 snapshot (one transaction). */
  async insert(values: InsertSkill): Promise<SkillRow> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(t.skills)
        .values({ ...values, version: 1 })
        .returning();
      await tx.insert(t.skillVersions).values({ skillId: row!.id, version: 1, body: row!.body });
      return row!;
    });
  }

  /**
   * Update; a changed body bumps the version in SQL (`version + 1`, so two
   * concurrent edits cannot reuse a number) and snapshots it in the same
   * transaction.
   */
  async update(
    workspaceId: string,
    id: string,
    patch: UpdateSkill,
    bumpVersion: boolean,
  ): Promise<SkillRow | undefined> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(t.skills)
        .set({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.type !== undefined ? { type: patch.type } : {}),
          ...(patch.body !== undefined ? { body: patch.body } : {}),
          ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
          ...(bumpVersion ? { version: sql`${t.skills.version} + 1` } : {}),
        })
        .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, id)))
        .returning();
      if (bumpVersion && row) {
        await tx
          .insert(t.skillVersions)
          .values({ skillId: row.id, version: row.version, body: row.body });
      }
      return row;
    });
  }

  /** Body snapshots of one skill, newest first (workspace-scoped via the join). */
  async listVersions(
    workspaceId: string,
    skillId: string,
  ): Promise<{ version: number; body: string; createdAt: Date | null }[]> {
    return this.db
      .select({ version: t.skillVersions.version, body: t.skillVersions.body, createdAt: t.skillVersions.createdAt })
      .from(t.skillVersions)
      .innerJoin(t.skills, eq(t.skills.id, t.skillVersions.skillId))
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skillVersions.skillId, skillId)))
      .orderBy(desc(t.skillVersions.version));
  }

  async delete(workspaceId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, id)))
      .returning({ id: t.skills.id });
    return rows.length > 0;
  }
}
