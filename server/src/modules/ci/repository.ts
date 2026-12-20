import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { CiFailOn, CiPostAs, CiInstallMethod, CiRunStatus, Provider, ReviewStrategy } from '@devdigest/shared';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { CiRunView, InstallationView } from './helpers.js';

/**
 * ci data access — the only file in this module that touches Drizzle.
 * `ci_installations` has no workspace_id: every query is scoped through
 * `agents.workspace_id` (installations) or `agent_runs.workspace_id` (runs).
 */

export interface CiAgent {
  id: string;
  name: string;
  provider: Provider;
  model: string;
  systemPrompt: string;
  strategy: ReviewStrategy;
  ciFailOn: CiFailOn;
}

export interface CiRepoInfo {
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
}

export interface InstallationRecord extends InstallationView {
  agentSlug: string;
  manifestHash: string | null;
}

export interface WorkspaceInstallation extends InstallationRecord {
  agentName: string;
}

export interface UpsertInstallation {
  agentId: string;
  repo: string;
  postAs: CiPostAs;
  triggers: string[];
  installMethod: CiInstallMethod;
  prUrl: string | null;
  workflowVersion: number;
  agentSlug: string;
  manifestHash: string;
}

export interface RecordCiRun {
  workspaceId: string;
  agentId: string;
  provider: string | null;
  model: string | null;
  installationId: string;
  prId: string | null;
  githubRunId: number;
  runAttempt: number;
  repo: string;
  prNumber: number | null;
  prTitle: string | null;
  ranAt: Date;
  githubUrl: string;
  status: CiRunStatus;
  commitSha: string | null;
  verdict: string | null;
  findingsCount: number | null;
  critical: number | null;
  warning: number | null;
  suggestion: number | null;
  blockers: number | null;
  costUsd: number | null;
  durationMs: number | null;
  failureReason: string | null;
}

const installationColumns = {
  id: t.ciInstallations.id,
  agentId: t.ciInstallations.agentId,
  repo: t.ciInstallations.repo,
  targetType: t.ciInstallations.targetType,
  installedAt: t.ciInstallations.installedAt,
  postAs: t.ciInstallations.postAs,
  triggers: t.ciInstallations.triggers,
  installMethod: t.ciInstallations.installMethod,
  prUrl: t.ciInstallations.prUrl,
  workflowVersion: t.ciInstallations.workflowVersion,
  agentSlug: t.ciInstallations.agentSlug,
  manifestHash: t.ciInstallations.manifestHash,
};

export class CiRepository {
  constructor(private db: Db) {}

  async findAgent(workspaceId: string, agentId: string): Promise<CiAgent | null> {
    const [row] = await this.db
      .select({
        id: t.agents.id,
        name: t.agents.name,
        provider: t.agents.provider,
        model: t.agents.model,
        systemPrompt: t.agents.systemPrompt,
        strategy: t.agents.strategy,
        ciFailOn: t.agents.ciFailOn,
      })
      .from(t.agents)
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.id, agentId)));
    return row ?? null;
  }

  /** Linked skills of an agent in link order (name + body only). */
  async listLinkedSkills(agentId: string): Promise<{ name: string; body: string }[]> {
    return this.db
      .select({ name: t.skills.name, body: t.skills.body })
      .from(t.agentSkills)
      .innerJoin(t.skills, eq(t.agentSkills.skillId, t.skills.id))
      .where(eq(t.agentSkills.agentId, agentId))
      .orderBy(asc(t.agentSkills.order));
  }

  async findRepo(workspaceId: string, fullName: string): Promise<CiRepoInfo | null> {
    const [row] = await this.db
      .select({
        owner: t.repos.owner,
        name: t.repos.name,
        fullName: t.repos.fullName,
        defaultBranch: t.repos.defaultBranch,
      })
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.fullName, fullName)));
    return row ?? null;
  }

  /** Installations on `repo` across the workspace (any agent), with agent names. */
  async installationsForRepo(workspaceId: string, repo: string): Promise<WorkspaceInstallation[]> {
    return this.db
      .select({ ...installationColumns, agentName: t.agents.name })
      .from(t.ciInstallations)
      .innerJoin(t.agents, eq(t.ciInstallations.agentId, t.agents.id))
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.ciInstallations.repo, repo)));
  }

  async installationsForAgent(workspaceId: string, agentId: string): Promise<InstallationRecord[]> {
    return this.db
      .select(installationColumns)
      .from(t.ciInstallations)
      .innerJoin(t.agents, eq(t.ciInstallations.agentId, t.agents.id))
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.ciInstallations.agentId, agentId)))
      .orderBy(asc(t.ciInstallations.repo));
  }

  async installationsForWorkspace(workspaceId: string): Promise<(WorkspaceInstallation & {
    agentProvider: string;
    agentModel: string;
  })[]> {
    return this.db
      .select({
        ...installationColumns,
        agentName: t.agents.name,
        agentProvider: t.agents.provider,
        agentModel: t.agents.model,
      })
      .from(t.ciInstallations)
      .innerJoin(t.agents, eq(t.ciInstallations.agentId, t.agents.id))
      .where(eq(t.agents.workspaceId, workspaceId))
      .orderBy(asc(t.ciInstallations.repo));
  }

  /** AC-31/AC-32: one row per (agent, repo); a repeat export updates it in place. */
  async upsertInstallation(v: UpsertInstallation): Promise<InstallationRecord> {
    const values = {
      postAs: v.postAs,
      triggers: v.triggers,
      installMethod: v.installMethod,
      prUrl: v.prUrl,
      workflowVersion: v.workflowVersion,
      agentSlug: v.agentSlug,
      manifestHash: v.manifestHash,
      updatedAt: new Date(),
    };
    const [row] = await this.db
      .insert(t.ciInstallations)
      .values({ agentId: v.agentId, repo: v.repo, targetType: 'gha', ...values })
      .onConflictDoUpdate({
        target: [t.ciInstallations.agentId, t.ciInstallations.repo],
        set: values,
      })
      .returning(installationColumns);
    return row!;
  }

  /** github_run_id → stored run_attempt, for the given run ids of ONE installation. */
  async knownRunAttempts(installationId: string, githubRunIds: number[]): Promise<Map<number, number>> {
    if (githubRunIds.length === 0) return new Map();
    const rows = await this.db
      .select({ id: t.ciRuns.githubRunId, attempt: t.ciRuns.runAttempt })
      .from(t.ciRuns)
      .where(
        and(eq(t.ciRuns.ciInstallationId, installationId), inArray(t.ciRuns.githubRunId, githubRunIds)),
      );
    return new Map(rows.filter((r) => r.id !== null).map((r) => [r.id!, r.attempt ?? 0]));
  }

  async findPrId(workspaceId: string, repoFullName: string, prNumber: number): Promise<string | null> {
    const [row] = await this.db
      .select({ id: t.pullRequests.id })
      .from(t.pullRequests)
      .innerJoin(t.repos, eq(t.pullRequests.repoId, t.repos.id))
      .where(
        and(
          eq(t.pullRequests.workspaceId, workspaceId),
          eq(t.repos.fullName, repoFullName),
          eq(t.pullRequests.number, prNumber),
        ),
      );
    return row?.id ?? null;
  }

  /**
   * AC-36/AC-37: in ONE transaction, upsert `ci_runs` keyed by
   * (ci_installation_id, github_run_id) — never github_run_id alone, so one
   * installation can never overwrite another's run — and
   * insert/update its linked `agent_runs` row (source='ci'). A re-run attempt
   * replaces the earlier result in place.
   */
  async recordCiRun(v: RecordCiRun): Promise<void> {
    await this.db.transaction(async (tx) => {
      const agentRun = {
        workspaceId: v.workspaceId,
        agentId: v.agentId,
        prId: v.prId,
        ranAt: v.ranAt,
        provider: v.provider,
        model: v.model,
        durationMs: v.durationMs,
        costUsd: v.costUsd,
        status: v.failureReason ? 'failed' : 'done',
        error: v.failureReason,
        source: 'ci' as const,
        findingsCount: v.findingsCount,
        blockers: v.blockers,
      };
      const [existing] = await tx
        .select({ agentRunId: t.ciRuns.agentRunId })
        .from(t.ciRuns)
        .where(
          and(eq(t.ciRuns.ciInstallationId, v.installationId), eq(t.ciRuns.githubRunId, v.githubRunId)),
        );

      let agentRunId = existing?.agentRunId ?? null;
      if (agentRunId) {
        await tx.update(t.agentRuns).set(agentRun).where(eq(t.agentRuns.id, agentRunId));
      } else {
        const [inserted] = await tx
          .insert(t.agentRuns)
          .values(agentRun)
          .returning({ id: t.agentRuns.id });
        agentRunId = inserted!.id;
      }

      const ciRun = {
        ciInstallationId: v.installationId,
        prNumber: v.prNumber,
        ranAt: v.ranAt,
        status: v.status,
        findingsCount: v.findingsCount,
        costUsd: v.costUsd,
        githubUrl: v.githubUrl,
        source: 'ci',
        runAttempt: v.runAttempt,
        repo: v.repo,
        prTitle: v.prTitle,
        commitSha: v.commitSha,
        verdict: v.verdict,
        critical: v.critical,
        warning: v.warning,
        suggestion: v.suggestion,
        blockers: v.blockers,
        durationMs: v.durationMs,
        failureReason: v.failureReason,
        agentRunId,
      };
      await tx
        .insert(t.ciRuns)
        .values({ githubRunId: v.githubRunId, ...ciRun })
        .onConflictDoUpdate({ target: [t.ciRuns.ciInstallationId, t.ciRuns.githubRunId], set: ciRun });
    });
  }

  /** Latest run (status + time) per installation. */
  async latestRunPerInstallation(
    installationIds: string[],
  ): Promise<Map<string, { status: string | null; ranAt: Date | null }>> {
    const out = new Map<string, { status: string | null; ranAt: Date | null }>();
    if (installationIds.length === 0) return out;
    const rows = await this.db
      .select({ installationId: t.ciRuns.ciInstallationId, status: t.ciRuns.status, ranAt: t.ciRuns.ranAt })
      .from(t.ciRuns)
      .where(inArray(t.ciRuns.ciInstallationId, installationIds))
      .orderBy(desc(t.ciRuns.ranAt));
    for (const r of rows) {
      if (r.installationId && !out.has(r.installationId)) {
        out.set(r.installationId, { status: r.status, ranAt: r.ranAt });
      }
    }
    return out;
  }

  /** CI runs in the workspace, newest first, with optional agent/repo filters. */
  async listRuns(
    workspaceId: string,
    filters: { agentId?: string; repo?: string; limit: number },
  ): Promise<CiRunView[]> {
    const conditions = [eq(t.agentRuns.workspaceId, workspaceId)];
    if (filters.agentId) conditions.push(eq(t.agentRuns.agentId, filters.agentId));
    if (filters.repo) conditions.push(eq(t.ciRuns.repo, filters.repo));
    return this.db
      .select({
        id: t.ciRuns.id,
        ciInstallationId: t.ciRuns.ciInstallationId,
        prNumber: t.ciRuns.prNumber,
        ranAt: t.ciRuns.ranAt,
        status: t.ciRuns.status,
        findingsCount: t.ciRuns.findingsCount,
        costUsd: t.ciRuns.costUsd,
        githubUrl: t.ciRuns.githubUrl,
        source: t.ciRuns.source,
        repo: t.ciRuns.repo,
        prTitle: t.ciRuns.prTitle,
        commitSha: t.ciRuns.commitSha,
        verdict: t.ciRuns.verdict,
        critical: t.ciRuns.critical,
        warning: t.ciRuns.warning,
        suggestion: t.ciRuns.suggestion,
        blockers: t.ciRuns.blockers,
        durationMs: t.ciRuns.durationMs,
        failureReason: t.ciRuns.failureReason,
        githubRunId: t.ciRuns.githubRunId,
        agentId: t.agentRuns.agentId,
        agentName: t.agents.name,
      })
      .from(t.ciRuns)
      .innerJoin(t.agentRuns, eq(t.ciRuns.agentRunId, t.agentRuns.id))
      .leftJoin(t.agents, eq(t.agentRuns.agentId, t.agents.id))
      .where(and(...conditions))
      .orderBy(desc(t.ciRuns.ranAt))
      .limit(filters.limit);
  }
}
