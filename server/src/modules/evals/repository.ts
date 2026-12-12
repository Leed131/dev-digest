/**
 * Eval Pipeline — data access (Infrastructure). The ONLY place in the evals
 * module that touches Drizzle. Every query is workspace-scoped.
 */
import { and, desc, eq, getTableColumns, inArray, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

export type EvalCaseRow = typeof t.evalCases.$inferSelect;
export type EvalRunRow = typeof t.evalRuns.$inferSelect;
/** A run without its (large) snapshot columns — enough for summaries and lists. */
export type EvalRunSummaryRow = Omit<EvalRunRow, 'configSnapshot' | 'casesSnapshot'>;

const { configSnapshot: _cfg, casesSnapshot: _cases, ...runSummaryColumns } = getTableColumns(t.evalRuns);

/** Cap on runs read for the dashboard (all agents together). */
const DASHBOARD_RUNS_LIMIT = 500;
export type EvalRunResultRow = typeof t.evalRunResults.$inferSelect;
export type NewEvalCase = typeof t.evalCases.$inferInsert;
export type NewEvalRun = typeof t.evalRuns.$inferInsert;
export type NewEvalRunResult = typeof t.evalRunResults.$inferInsert;

export class EvalsRepository {
  constructor(private db: Db) {}

  // ---- cases ---------------------------------------------------------------

  listCases(workspaceId: string, agentId: string): Promise<EvalCaseRow[]> {
    return this.db
      .select()
      .from(t.evalCases)
      .where(
        and(
          eq(t.evalCases.workspaceId, workspaceId),
          eq(t.evalCases.ownerKind, 'agent'),
          eq(t.evalCases.ownerId, agentId),
        ),
      )
      .orderBy(t.evalCases.createdAt, t.evalCases.name);
  }

  async getCase(workspaceId: string, id: string): Promise<EvalCaseRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.evalCases)
      .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.id, id)));
    return row;
  }

  async findCaseBySource(agentId: string, findingId: string): Promise<EvalCaseRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.evalCases)
      .where(and(eq(t.evalCases.ownerId, agentId), eq(t.evalCases.sourceFindingId, findingId)));
    return row;
  }

  async findCaseByName(agentId: string, name: string): Promise<EvalCaseRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.evalCases)
      .where(and(eq(t.evalCases.ownerId, agentId), eq(t.evalCases.name, name)));
    return row;
  }

  async insertCase(values: NewEvalCase): Promise<EvalCaseRow> {
    const [row] = await this.db.insert(t.evalCases).values(values).returning();
    return row!;
  }

  async updateCase(
    workspaceId: string,
    id: string,
    patch: Partial<NewEvalCase>,
  ): Promise<EvalCaseRow | undefined> {
    const [row] = await this.db
      .update(t.evalCases)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.id, id)))
      .returning();
    return row;
  }

  async deleteCase(workspaceId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(t.evalCases)
      .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.id, id)))
      .returning({ id: t.evalCases.id });
    return rows.length > 0;
  }

  /** Active case counts per agent (dashboard). */
  async activeCaseCounts(workspaceId: string): Promise<Map<string, number>> {
    const rows = await this.db
      .select({ ownerId: t.evalCases.ownerId, n: sql<number>`count(*)::int` })
      .from(t.evalCases)
      .where(
        and(
          eq(t.evalCases.workspaceId, workspaceId),
          eq(t.evalCases.ownerKind, 'agent'),
          eq(t.evalCases.status, 'active'),
        ),
      )
      .groupBy(t.evalCases.ownerId);
    return new Map(rows.map((r) => [r.ownerId, r.n]));
  }

  // ---- runs ----------------------------------------------------------------

  /**
   * Read the agent's active cases and insert the run row in ONE transaction,
   * so the snapshot is exactly the set that existed when the run started
   * (spec AC-16). `build` turns the selected cases into the run values.
   */
  async createRunWithSnapshot(
    workspaceId: string,
    agentId: string,
    caseId: string | null,
    build: (cases: EvalCaseRow[]) => NewEvalRun,
  ): Promise<EvalRunRow> {
    return this.db.transaction(async (tx) => {
      const where = [
        eq(t.evalCases.workspaceId, workspaceId),
        eq(t.evalCases.ownerKind, 'agent'),
        eq(t.evalCases.ownerId, agentId),
      ];
      if (caseId) where.push(eq(t.evalCases.id, caseId));
      else where.push(eq(t.evalCases.status, 'active'));
      const cases = await tx
        .select()
        .from(t.evalCases)
        .where(and(...where))
        .orderBy(t.evalCases.createdAt, t.evalCases.name);
      const [row] = await tx.insert(t.evalRuns).values(build(cases)).returning();
      return row!;
    });
  }

  async runningRunFor(agentId: string): Promise<EvalRunRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.evalRuns)
      .where(and(eq(t.evalRuns.ownerId, agentId), eq(t.evalRuns.status, 'running')))
      .limit(1);
    return row;
  }

  async getRun(workspaceId: string, id: string): Promise<EvalRunRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.evalRuns)
      .where(and(eq(t.evalRuns.workspaceId, workspaceId), eq(t.evalRuns.id, id)));
    return row;
  }

  /** Unscoped read used by the background runner (it already owns the id). */
  async getRunById(id: string): Promise<EvalRunRow | undefined> {
    const [row] = await this.db.select().from(t.evalRuns).where(eq(t.evalRuns.id, id));
    return row;
  }

  listRuns(workspaceId: string, agentId: string, limit = 50): Promise<EvalRunSummaryRow[]> {
    return this.db
      .select(runSummaryColumns)
      .from(t.evalRuns)
      .where(and(eq(t.evalRuns.workspaceId, workspaceId), eq(t.evalRuns.ownerId, agentId)))
      .orderBy(desc(t.evalRuns.ranAt))
      .limit(limit);
  }

  /** Suite runs of several agents (dashboard), newest first. */
  listSuiteRunsForAgents(workspaceId: string, agentIds: string[]): Promise<EvalRunSummaryRow[]> {
    if (agentIds.length === 0) return Promise.resolve([]);
    return this.db
      .select(runSummaryColumns)
      .from(t.evalRuns)
      .where(
        and(
          eq(t.evalRuns.workspaceId, workspaceId),
          eq(t.evalRuns.scope, 'suite'),
          inArray(t.evalRuns.ownerId, agentIds),
        ),
      )
      .orderBy(desc(t.evalRuns.ranAt))
      .limit(DASHBOARD_RUNS_LIMIT);
  }

  async completeRun(id: string, patch: Partial<NewEvalRun>): Promise<void> {
    await this.db.update(t.evalRuns).set(patch).where(eq(t.evalRuns.id, id));
  }

  async insertResult(values: NewEvalRunResult): Promise<void> {
    await this.db.insert(t.evalRunResults).values(values);
  }

  listResults(runId: string): Promise<EvalRunResultRow[]> {
    return this.db
      .select()
      .from(t.evalRunResults)
      .where(eq(t.evalRunResults.runId, runId))
      .orderBy(t.evalRunResults.caseName);
  }

  /** Results of several runs (latest-result-per-case lookup). */
  listResultsForRuns(runIds: string[]): Promise<EvalRunResultRow[]> {
    if (runIds.length === 0) return Promise.resolve([]);
    return this.db.select().from(t.evalRunResults).where(inArray(t.evalRunResults.runId, runIds));
  }

  /** Runs left `running` by a dead process are marked failed (spec edge case). */
  async failStaleRuns(olderThan: Date): Promise<number> {
    const rows = await this.db
      .update(t.evalRuns)
      .set({ status: 'failed', error: 'interrupted (server restarted)', finishedAt: new Date() })
      .where(and(eq(t.evalRuns.status, 'running'), lt(t.evalRuns.ranAt, olderThan)))
      .returning({ id: t.evalRuns.id });
    return rows.length;
  }
}
