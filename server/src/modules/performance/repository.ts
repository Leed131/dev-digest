import { and, asc, eq, gte, isNotNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { Period, RunFact } from './aggregate.js';

/** The agent fields the performance screens show. */
export interface AgentHeader {
  id: string;
  name: string;
  provider: string;
  model: string;
}

/** `running` rows have no result yet; legacy rows with a null status are finished. */
const isFinished = sql`${t.agentRuns.status} is distinct from 'running'`;

const countWhere = (condition: ReturnType<typeof sql>) =>
  sql<number>`(count(*) filter (where ${condition}))::int`;

const NO_FINDINGS: RunFact['findings'] = {
  total: 0,
  accepted: 0,
  dismissed: 0,
  critical: 0,
  warning: 0,
  suggestion: 0,
};

/** Read-only access to saved runs and findings. */
export class PerformanceRepository {
  constructor(private readonly db: Db) {}

  async listAgents(workspaceId: string): Promise<AgentHeader[]> {
    return this.db
      .select({ id: t.agents.id, name: t.agents.name, provider: t.agents.provider, model: t.agents.model })
      .from(t.agents)
      .where(eq(t.agents.workspaceId, workspaceId))
      .orderBy(asc(t.agents.name));
  }

  async getAgent(workspaceId: string, agentId: string): Promise<AgentHeader | null> {
    const [row] = await this.db
      .select({ id: t.agents.id, name: t.agents.name, provider: t.agents.provider, model: t.agents.model })
      .from(t.agents)
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.id, agentId)));
    return row ?? null;
  }

  /**
   * Finished runs of the period (oldest→newest), of one agent or of the whole
   * workspace. Findings are attributed to the run that produced them
   * (reviews.run_id), so a decision made later still counts for that run.
   */
  async finishedRuns(workspaceId: string, period: Period, agentId?: string): Promise<RunFact[]> {
    const inScope = and(
      eq(t.agentRuns.workspaceId, workspaceId),
      isFinished,
      gte(t.agentRuns.ranAt, period.from),
      lt(t.agentRuns.ranAt, period.to),
      agentId ? eq(t.agentRuns.agentId, agentId) : undefined,
    );

    const runs = await this.db
      .select({
        runId: t.agentRuns.id,
        agentId: t.agentRuns.agentId,
        ranAt: t.agentRuns.ranAt,
        model: t.agentRuns.model,
        status: t.agentRuns.status,
        durationMs: t.agentRuns.durationMs,
        costUsd: t.agentRuns.costUsd,
        findingsCount: t.agentRuns.findingsCount,
      })
      .from(t.agentRuns)
      .where(inScope)
      .orderBy(asc(t.agentRuns.ranAt), asc(t.agentRuns.id));

    const counts = await this.db
      .select({
        runId: t.reviews.runId,
        total: sql<number>`count(*)::int`,
        accepted: countWhere(sql`${t.findings.acceptedAt} is not null`),
        dismissed: countWhere(sql`${t.findings.dismissedAt} is not null`),
        critical: countWhere(sql`${t.findings.severity} = 'CRITICAL'`),
        warning: countWhere(sql`${t.findings.severity} = 'WARNING'`),
        suggestion: countWhere(sql`${t.findings.severity} = 'SUGGESTION'`),
      })
      .from(t.findings)
      .innerJoin(t.reviews, eq(t.reviews.id, t.findings.reviewId))
      .innerJoin(t.agentRuns, eq(t.agentRuns.id, t.reviews.runId))
      .where(and(inScope, isNotNull(t.reviews.runId)))
      .groupBy(t.reviews.runId);

    const byRun = new Map(counts.map(({ runId, ...findings }) => [runId, findings]));
    return runs.map((run) => ({ ...run, findings: byRun.get(run.runId) ?? NO_FINDINGS }));
  }

  /** Whether the workspace has any finished run at all. */
  async hasFinishedRuns(workspaceId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: t.agentRuns.id })
      .from(t.agentRuns)
      .where(and(eq(t.agentRuns.workspaceId, workspaceId), isFinished))
      .limit(1);
    return rows.length > 0;
  }
}
