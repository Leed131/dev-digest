import type { AgentPerf, AgentPerfRow, AgentStats, MostActiveAgent, StatsPeriod } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { NotFoundError } from '../../platform/errors.js';
import {
  acceptRate,
  aggregateRuns,
  costBreakdown,
  costByModel,
  findingsTrend,
  hasEnoughDecisions,
  inPeriod,
  precedingPeriod,
  runsSeries,
  type Period,
  type RunFact,
} from './aggregate.js';
import { DELETED_AGENTS_NAME, MIN_DECISIONS } from './constants.js';
import { PerformanceRepository, type AgentHeader } from './repository.js';

const toPeriodDto = (p: Period): StatsPeriod => ({ from: p.from.toISOString(), to: p.to.toISOString() });

/** Most runs wins; a tie goes to the agent that ran last. Deleted agents are not one agent, so they never win. */
function mostActive(rows: AgentPerfRow[]): MostActiveAgent | null {
  const [top] = rows
    .filter((r): r is AgentPerfRow & { agent_id: string } => r.agent_id !== null && r.runs > 0)
    .sort((a, b) => b.runs - a.runs || (b.last_run_at ?? '').localeCompare(a.last_run_at ?? ''));
  if (!top) return null;
  const { agent_id, agent_name, runs, accept_rate, decisions } = top;
  return { agent_id, agent_name, runs, accept_rate, decisions };
}

function toRow(agent: AgentHeader | null, runs: RunFact[], prevRuns: RunFact[]): AgentPerfRow {
  const metrics = aggregateRuns(runs);
  const prev = aggregateRuns(prevRuns);
  const comparable = hasEnoughDecisions(metrics) && hasEnoughDecisions(prev);
  return {
    ...metrics,
    agent_id: agent?.id ?? null,
    agent_name: agent?.name ?? DELETED_AGENTS_NAME,
    provider: agent?.provider ?? null,
    model: agent?.model ?? null,
    prev_accept_rate: comparable ? prev.accept_rate : null,
  };
}

/**
 * Reads for the agent Stats tab and the Agent Performance dashboard. Saved runs
 * and findings only: no LLM, GitHub or git access, and nothing is written.
 */
export class PerformanceService {
  private readonly repo: PerformanceRepository;

  constructor(container: Container) {
    this.repo = new PerformanceRepository(container.db);
  }

  async agentStats(workspaceId: string, agentId: string, period: Period): Promise<AgentStats> {
    const agent = await this.repo.getAgent(workspaceId, agentId);
    if (!agent) throw new NotFoundError('Agent not found');
    const runs = await this.repo.finishedRuns(workspaceId, period, agentId);
    return {
      ...aggregateRuns(runs),
      agent_id: agent.id,
      agent_name: agent.name,
      period: toPeriodDto(period),
      min_decisions: MIN_DECISIONS,
      cost_source: 'devdigest_estimate',
      trend: findingsTrend(runs),
    };
  }

  async performance(workspaceId: string, period: Period): Promise<AgentPerf> {
    const preceding = precedingPeriod(period);
    const [agents, loaded] = await Promise.all([
      this.repo.listAgents(workspaceId),
      this.repo.finishedRuns(workspaceId, { from: preceding.from, to: period.to }),
    ]);
    const names = new Map(agents.map((a) => [a.id, a.name]));
    // An agent can appear or disappear between the two reads: without a row of its
    // own, its runs belong to the collecting row, so rows always add up to the total.
    const known = loaded.map((r) => (r.agentId !== null && !names.has(r.agentId) ? { ...r, agentId: null } : r));
    const runs = known.filter((r) => inPeriod(r, period));
    const prevRuns = known.filter((r) => inPeriod(r, preceding));

    const ofAgent = (id: string | null) => (r: RunFact) => r.agentId === id;
    const rows = agents.map((a) => toRow(a, runs.filter(ofAgent(a.id)), prevRuns.filter(ofAgent(a.id))));
    if (runs.some(ofAgent(null))) {
      rows.push(toRow(null, runs.filter(ofAgent(null)), prevRuns.filter(ofAgent(null))));
    }

    const total = aggregateRuns(runs);
    return {
      period: toPeriodDto(period),
      min_decisions: MIN_DECISIONS,
      cost_source: 'devdigest_estimate',
      has_runs_outside_period: runs.length === 0 && (await this.repo.hasFinishedRuns(workspaceId)),
      summary: {
        runs: total.runs,
        total_cost_usd: total.total_cost_usd,
        runs_without_cost: total.runs_without_cost,
        prev_total_cost_usd: aggregateRuns(prevRuns).total_cost_usd,
        avg_accept_rate: acceptRate(total.accepted, total.dismissed),
        decisions: total.decisions,
        most_active_agent: mostActive(rows),
      },
      runs_series: runsSeries(runs, period),
      agents: rows,
      cost_by_agent: costBreakdown(
        runs,
        (r) => r.agentId,
        (id) => (id && names.get(id)) || DELETED_AGENTS_NAME,
      ),
      cost_by_model: costByModel(runs),
    };
  }
}
