import { and, asc, count, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import type {
  AgentColumnFinding,
  Finding,
  MultiAgentRunSummary,
  RepoMultiAgentRunSummary,
  RunEstimate,
} from '@devdigest/shared';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import { ESTIMATE_WINDOW } from './constants.js';

/** Header data of one multi-agent run (workspace-scoped). */
export interface MultiRunHeader {
  id: string;
  pr_id: string;
  pr_number: number | null;
  pr_title: string | null;
  ran_at: string;
}

/** One linked agent run with its agent + review data (pre-column, raw status). */
export interface LinkedRun {
  run_id: string;
  agent_id: string | null;
  agent_name: string | null;
  provider: string | null;
  model: string | null;
  status: string | null;
  error: string | null;
  duration_ms: number | null;
  cost_usd: number | null;
  run_score: number | null;
  verdict: string | null;
  summary: string | null;
  review_score: number | null;
}

/**
 * Read-only Drizzle access for the multi-agent module. Row types never leave
 * this file — every method returns snake_case DTO-shaped values.
 */
export class MultiAgentRepository {
  constructor(private readonly db: Db) {}

  async getMultiRun(workspaceId: string, id: string): Promise<MultiRunHeader | null> {
    const [row] = await this.db
      .select({
        id: t.multiAgentRuns.id,
        prId: t.multiAgentRuns.prId,
        ranAt: t.multiAgentRuns.ranAt,
        prNumber: t.pullRequests.number,
        prTitle: t.pullRequests.title,
      })
      .from(t.multiAgentRuns)
      .leftJoin(t.pullRequests, eq(t.pullRequests.id, t.multiAgentRuns.prId))
      .where(and(eq(t.multiAgentRuns.id, id), eq(t.multiAgentRuns.workspaceId, workspaceId)));
    if (!row) return null;
    return {
      id: row.id,
      pr_id: row.prId,
      pr_number: row.prNumber ?? null,
      pr_title: row.prTitle ?? null,
      ran_at: row.ranAt.toISOString(),
    };
  }

  /** Agent runs linked to a multi-agent run, with agent name and (if any) the run's review. */
  async linkedRuns(workspaceId: string, multiRunId: string): Promise<LinkedRun[]> {
    const rows = await this.db
      .select({ run: t.agentRuns, agentName: t.agents.name })
      .from(t.agentRuns)
      .leftJoin(t.agents, eq(t.agents.id, t.agentRuns.agentId))
      .where(and(eq(t.agentRuns.multiAgentRunId, multiRunId), eq(t.agentRuns.workspaceId, workspaceId)));
    const runIds = rows.map((r) => r.run.id);
    const reviewByRun = new Map<string, { verdict: string | null; summary: string | null; score: number | null }>();
    if (runIds.length > 0) {
      const reviews = await this.db
        .select({
          runId: t.reviews.runId,
          verdict: t.reviews.verdict,
          summary: t.reviews.summary,
          score: t.reviews.score,
        })
        .from(t.reviews)
        .where(and(inArray(t.reviews.runId, runIds), eq(t.reviews.kind, 'review')))
        .orderBy(asc(t.reviews.createdAt));
      for (const r of reviews) {
        if (r.runId && !reviewByRun.has(r.runId)) reviewByRun.set(r.runId, r);
      }
    }
    return rows.map(({ run, agentName }) => {
      const review = reviewByRun.get(run.id);
      return {
        run_id: run.id,
        agent_id: run.agentId,
        agent_name: agentName ?? null,
        provider: run.provider,
        model: run.model,
        status: run.status,
        error: run.error,
        duration_ms: run.durationMs,
        cost_usd: run.costUsd,
        run_score: run.score,
        verdict: review?.verdict ?? null,
        summary: review?.summary ?? null,
        review_score: review?.score ?? null,
      };
    });
  }

  /** Full persisted findings of the given runs, attributed to agent + run (via reviews.run_id). */
  async findingsForRuns(runIds: string[]): Promise<AgentColumnFinding[]> {
    if (runIds.length === 0) return [];
    const rows = await this.db
      .select({ f: t.findings, runId: t.reviews.runId, agentId: t.reviews.agentId })
      .from(t.findings)
      .innerJoin(t.reviews, eq(t.reviews.id, t.findings.reviewId))
      .where(inArray(t.reviews.runId, runIds));
    return rows
      .filter((r): r is typeof r & { runId: string } => r.runId !== null)
      .map(({ f, runId, agentId }) => ({
        id: f.id,
        severity: f.severity as Finding['severity'],
        category: f.category as Finding['category'],
        title: f.title,
        file: f.file,
        start_line: f.startLine,
        end_line: f.endLine,
        rationale: f.rationale,
        suggestion: f.suggestion ?? null,
        confidence: f.confidence,
        kind: (f.kind as Finding['kind']) ?? 'finding',
        trifecta_components: (f.trifectaComponents as Finding['trifecta_components']) ?? null,
        evidence: null,
        review_id: f.reviewId,
        accepted_at: f.acceptedAt?.toISOString() ?? null,
        dismissed_at: f.dismissedAt?.toISOString() ?? null,
        agent_id: agentId,
        run_id: runId,
      }));
  }

  /** True when the PR exists in the workspace. */
  async pullExists(workspaceId: string, prId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: t.pullRequests.id })
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.id, prId), eq(t.pullRequests.workspaceId, workspaceId)));
    return !!row;
  }

  /** Newest multi-agent runs for a PR with their linked agent-run counts. */
  async listForPull(workspaceId: string, prId: string, limit: number): Promise<MultiAgentRunSummary[]> {
    const rows = await this.db
      .select({
        id: t.multiAgentRuns.id,
        ranAt: t.multiAgentRuns.ranAt,
        agentCount: count(t.agentRuns.id),
      })
      .from(t.multiAgentRuns)
      .leftJoin(t.agentRuns, eq(t.agentRuns.multiAgentRunId, t.multiAgentRuns.id))
      .where(and(eq(t.multiAgentRuns.workspaceId, workspaceId), eq(t.multiAgentRuns.prId, prId)))
      .groupBy(t.multiAgentRuns.id, t.multiAgentRuns.ranAt)
      .orderBy(desc(t.multiAgentRuns.ranAt), desc(t.multiAgentRuns.id))
      .limit(limit);
    return rows.map((r) => ({ id: r.id, ran_at: r.ranAt.toISOString(), agent_count: Number(r.agentCount) }));
  }

  /** True when the repo exists in the workspace. */
  async repoExists(workspaceId: string, repoId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: t.repos.id })
      .from(t.repos)
      .where(and(eq(t.repos.id, repoId), eq(t.repos.workspaceId, workspaceId)));
    return !!row;
  }

  /** Newest multi-agent runs across a repo's PRs, with their PR and linked agent-run counts. */
  async listForRepo(workspaceId: string, repoId: string, limit: number): Promise<RepoMultiAgentRunSummary[]> {
    const rows = await this.db
      .select({
        id: t.multiAgentRuns.id,
        ranAt: t.multiAgentRuns.ranAt,
        prId: t.pullRequests.id,
        prNumber: t.pullRequests.number,
        prTitle: t.pullRequests.title,
        agentCount: count(t.agentRuns.id),
      })
      .from(t.multiAgentRuns)
      .innerJoin(t.pullRequests, eq(t.pullRequests.id, t.multiAgentRuns.prId))
      .leftJoin(t.agentRuns, eq(t.agentRuns.multiAgentRunId, t.multiAgentRuns.id))
      .where(and(eq(t.multiAgentRuns.workspaceId, workspaceId), eq(t.pullRequests.repoId, repoId)))
      .groupBy(
        t.multiAgentRuns.id,
        t.multiAgentRuns.ranAt,
        t.pullRequests.id,
        t.pullRequests.number,
        t.pullRequests.title,
      )
      .orderBy(desc(t.multiAgentRuns.ranAt), desc(t.multiAgentRuns.id))
      .limit(limit);
    return rows.map((r) => ({
      id: r.id,
      ran_at: r.ranAt.toISOString(),
      agent_count: Number(r.agentCount),
      pr_id: r.prId,
      pr_number: r.prNumber,
      pr_title: r.prTitle,
    }));
  }

  /**
   * Per workspace agent: sample size, avg duration and avg non-null cost over
   * its last ESTIMATE_WINDOW `done` + `local` runs (any PR). Agents without
   * such runs get sample_size 0 and nulls. One query.
   */
  async estimates(workspaceId: string): Promise<RunEstimate[]> {
    const ranked = this.db
      .select({
        agentId: t.agentRuns.agentId,
        durationMs: t.agentRuns.durationMs,
        costUsd: t.agentRuns.costUsd,
        rn: sql<number>`row_number() over (partition by ${t.agentRuns.agentId} order by ${t.agentRuns.ranAt} desc)`.as('rn'),
      })
      .from(t.agentRuns)
      .where(
        and(
          eq(t.agentRuns.workspaceId, workspaceId),
          eq(t.agentRuns.status, 'done'),
          eq(t.agentRuns.source, 'local'),
        ),
      )
      .as('ranked');
    const rows = await this.db
      .select({
        agentId: t.agents.id,
        sampleSize: sql<number>`count(${ranked.agentId})::int`,
        avgDurationMs: sql<number | null>`round(avg(${ranked.durationMs}))::int`,
        avgCostUsd: sql<number | null>`avg(${ranked.costUsd})::float8`,
      })
      .from(t.agents)
      .leftJoin(ranked, and(eq(ranked.agentId, t.agents.id), lte(ranked.rn, ESTIMATE_WINDOW)))
      .where(eq(t.agents.workspaceId, workspaceId))
      .groupBy(t.agents.id);
    return rows.map((r) => ({
      agent_id: r.agentId,
      sample_size: Number(r.sampleSize),
      avg_duration_ms: r.avgDurationMs === null ? null : Number(r.avgDurationMs),
      avg_cost_usd: r.avgCostUsd === null ? null : Number(r.avgCostUsd),
    }));
  }
}
