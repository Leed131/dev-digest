import type {
  AgentColumn,
  MultiAgentRun,
  MultiAgentRunSummary,
  RepoMultiAgentRunSummary,
  RunEstimatesResponse,
} from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { NotFoundError } from '../../platform/errors.js';
import { DELETED_AGENT_NAME, RECENT_LIMIT } from './constants.js';
import { computeTotals, groupFindings } from './grouping.js';
import { MultiAgentRepository, type LinkedRun } from './repository.js';

const COLUMN_STATUSES = ['running', 'done', 'failed', 'cancelled'] as const;
type ColumnStatus = (typeof COLUMN_STATUSES)[number];

function toColumnStatus(status: string | null): ColumnStatus {
  return (COLUMN_STATUSES as readonly string[]).includes(status ?? '') ? (status as ColumnStatus) : 'failed';
}

function toColumn(run: LinkedRun): Omit<AgentColumn, 'findings'> {
  const deleted = run.agent_id === null;
  return {
    run_id: run.run_id,
    agent_id: run.agent_id,
    agent_name: deleted ? DELETED_AGENT_NAME : (run.agent_name ?? DELETED_AGENT_NAME),
    provider: run.provider,
    model: run.model,
    status: toColumnStatus(run.status),
    error: run.error,
    verdict: run.verdict,
    score: run.review_score ?? run.run_score,
    summary: run.summary,
    duration_ms: run.duration_ms,
    cost_usd: run.cost_usd,
  };
}

/**
 * Multi-agent review reads: one grouped run (columns + totals + cross-agent
 * groups), the recent runs of a PR or repo, and per-agent duration/cost estimates.
 * Read-only; no LLM / GitHub / git access.
 */
export class MultiAgentService {
  private readonly repo: MultiAgentRepository;

  constructor(container: Container) {
    this.repo = new MultiAgentRepository(container.db);
  }

  async get(workspaceId: string, id: string): Promise<MultiAgentRun> {
    const header = await this.repo.getMultiRun(workspaceId, id);
    if (!header) throw new NotFoundError('Multi-agent run not found');

    const runs = await this.repo.linkedRuns(workspaceId, id);
    const findings = await this.repo.findingsForRuns(runs.map((r) => r.run_id));

    const columns: AgentColumn[] = runs
      .map((r) => ({ ...toColumn(r), findings: findings.filter((f) => f.run_id === r.run_id) }))
      .sort((a, b) => {
        const an = a.agent_name.toLowerCase();
        const bn = b.agent_name.toLowerCase();
        if (an !== bn) return an < bn ? -1 : 1;
        return a.run_id < b.run_id ? -1 : a.run_id > b.run_id ? 1 : 0;
      });

    return {
      ...header,
      ...computeTotals(columns),
      columns,
      conflicts: groupFindings(columns),
    };
  }

  async listForPull(workspaceId: string, prId: string): Promise<MultiAgentRunSummary[]> {
    if (!(await this.repo.pullExists(workspaceId, prId))) {
      throw new NotFoundError('Pull request not found');
    }
    return this.repo.listForPull(workspaceId, prId, RECENT_LIMIT);
  }

  /** Newest multi-agent runs across the repo's PRs (1..RECENT_LIMIT, default RECENT_LIMIT). */
  async listForRepo(workspaceId: string, repoId: string, limit = RECENT_LIMIT): Promise<RepoMultiAgentRunSummary[]> {
    if (!(await this.repo.repoExists(workspaceId, repoId))) {
      throw new NotFoundError('Repo not found');
    }
    return this.repo.listForRepo(workspaceId, repoId, Math.min(Math.max(limit, 1), RECENT_LIMIT));
  }

  async estimates(workspaceId: string): Promise<RunEstimatesResponse> {
    return { estimates: await this.repo.estimates(workspaceId) };
  }
}
