import type { Container } from '../../platform/container.js';
import type { FindingActionKind, RunEventKind, RunTrace } from '@devdigest/shared';
import { AppError, NotFoundError } from '../../platform/errors.js';
import type { AgentRow } from '../../db/rows.js';
import { ReviewRepository } from './repository.js';
import { type ReviewDto, type ReviewDtoFinding } from './helpers.js';
import { ReviewRunExecutor, type Logger } from './run-executor.js';
import { actOnFinding as actOnFindingImpl } from './findings.js';
import { reviewToDto } from './helpers.js';
import { MAX_MULTI_AGENTS } from './constants.js';

// Re-export DTO types + converters for backward-compatible imports from
// './service.js' (these previously lived here; logic now in ./helpers.ts).
export { findingRowToDto, reviewToDto } from './helpers.js';
export type { ReviewDto, ReviewDtoFinding } from './helpers.js';

/**
 * Review service (the core). Orchestrates:
 *   diff → assemblePrompt(system + repo-map + diff)
 *        → llm.completeStructured({ schema: Review }) (single-pass)
 *        → groundFindings(...) (citation gate — drops findings off the diff)
 *        → persist reviews + kept findings (+ grounding summary)
 *   while streaming RunEvents over container.runBus, and on completion writing
 *   the whole log as ONE RunTrace doc + an agent_runs row.
 *
 * Also: the finding accept/dismiss actions. The bulky run execution lives in
 * run-executor; this class keeps the public method surface.
 */
export class ReviewService {
  private repo: ReviewRepository;
  private agents: Container['agentsRepo'];
  private executor: ReviewRunExecutor;

  constructor(private container: Container) {
    this.repo = new ReviewRepository(container.db);
    this.agents = container.agentsRepo;
    this.executor = new ReviewRunExecutor(container, this.repo, this.agents);
  }

  // ===========================================================================
  // Run a review for one or all enabled agents on a PR.
  // ===========================================================================

  /**
   * Resolve which agents to run. Exactly one request form is allowed:
   *   - `{ all: true }`       → all enabled agents
   *   - `{ agentId }`         → that single agent
   *   - `{ agentIds: [...] }` → 1–8 distinct agents, grouped as a multi-agent run
   * Form errors → 400 `invalid_run_request`; unknown/foreign agent → 404. All
   * checks happen before any row is written.
   */
  async resolveTargets(
    workspaceId: string,
    opts: { agentId?: string; all?: boolean; agentIds?: string[] },
  ): Promise<{ targets: AgentRow[]; multi: boolean }> {
    if (opts.agentIds !== undefined) {
      const ids = opts.agentIds;
      if (opts.agentId !== undefined || opts.all !== undefined) {
        throw new AppError('invalid_run_request', 'Provide only one of agentId, all or agentIds', 400);
      }
      if (ids.length === 0) {
        throw new AppError('invalid_run_request', 'agentIds must not be empty', 400);
      }
      if (ids.length > MAX_MULTI_AGENTS) {
        throw new AppError('invalid_run_request', `agentIds accepts at most ${MAX_MULTI_AGENTS} agents`, 400);
      }
      if (new Set(ids).size !== ids.length) {
        throw new AppError('invalid_run_request', 'agentIds must not contain duplicates', 400);
      }
      const targets: AgentRow[] = [];
      for (const id of ids) {
        const agent = await this.agents.getById(workspaceId, id);
        if (!agent) throw new NotFoundError('Agent not found');
        targets.push(agent);
      }
      return { targets, multi: true };
    }
    if (opts.all) return { targets: await this.agents.listEnabled(workspaceId), multi: false };
    if (opts.agentId) {
      const agent = await this.agents.getById(workspaceId, opts.agentId);
      if (!agent) throw new NotFoundError('Agent not found');
      return { targets: [agent], multi: false };
    }
    throw new AppError('invalid_run_request', 'Provide agentId, all:true or agentIds', 400);
  }

  /** Delete a whole review run (one agent's pass) + its findings (cascade). */
  async deleteReview(workspaceId: string, reviewId: string): Promise<boolean> {
    return this.repo.deleteReview(workspaceId, reviewId);
  }

  /** In-flight runs for a PR (server-side source of truth, survives reload). */
  async activeRuns(workspaceId: string, prId: string) {
    return this.repo.activeRunsForPull(workspaceId, prId);
  }

  /** All runs for a PR (any status), newest first — the run history (incl. failures). */
  async listRuns(workspaceId: string, prId: string) {
    return this.repo.listRunsForPull(workspaceId, prId);
  }

  /** Delete one run from the history (+ its trace). */
  async deleteRun(workspaceId: string, runId: string): Promise<boolean> {
    return this.repo.deleteAgentRun(workspaceId, runId);
  }

  /**
   * Cancel an in-flight run. Signals a live runner to stop at its next
   * checkpoint AND marks the DB row cancelled + completes the bus immediately —
   * so cancel also works for ORPHANED runs (whose background process died on a
   * server restart) where signalling alone would do nothing.
   */
  async cancelRun(runId: string): Promise<void> {
    this.publish(runId, 'info', 'Cancellation requested — stopping…');
    this.container.runBus.cancel(runId);
    await this.repo.cancelRunIfRunning(runId);
    this.container.runBus.complete(runId);
  }

  /**
   * Rerun a completed review. Loads the original review's agent and PR,
   * creates a new run with the same agent, and kicks off execution.
   */
  async rerunReview(
    workspaceId: string,
    reviewId: string,
    logger?: Logger,
  ): Promise<{ run_id: string; agent_id: string; agent_name: string }> {
    // Load the original review to get agent ID and PR ID
    const review = await this.repo.getReviewScoped(workspaceId, reviewId);
    if (!review) throw new NotFoundError('Review not found');
    if (!review.agentId) throw new AppError('invalid_review', 'Cannot rerun a review without an agent', 400);

    // Load the PR and repo for the rerun
    const pull = await this.repo.getPull(workspaceId, review.prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const repo = await this.repo.getRepo(pull.repoId);
    if (!repo) throw new NotFoundError('Repo not found');

    // Load the agent to verify it still exists and is enabled
    const agent = await this.agents.getById(workspaceId, review.agentId);
    if (!agent) throw new NotFoundError('Agent not found or disabled');

    // Create a new run with the same agent
    const runId = await this.repo.createAgentRun({
      workspaceId,
      agentId: agent.id,
      prId: review.prId,
      provider: agent.provider,
      model: agent.model,
    });

    // Fire-and-forget: execute the new run in the background
    void this.executor.executeRuns(workspaceId, pull, repo, [{ agent, runId }], logger).catch((err) => {
      logger?.error(
        { reviewId, runId, err: (err as Error).message },
        'review: background rerun execution crashed',
      );
    });

    return { run_id: runId, agent_id: agent.id, agent_name: agent.name };
  }

  /** Reap runs left 'running' by a previous (now-dead) process. Called on boot. */
  async reapStaleRuns(): Promise<number> {
    return this.repo.reapStaleRunningRuns();
  }

  /**
   * Run a review for each target agent. Each agent gets its own runId
   * (= agent_runs.id) created up-front so the SSE route can be subscribed
   * before/while the run progresses. A partial failure in one agent does not
   * abort the others.
   */
  async runReview(
    workspaceId: string,
    prId: string,
    targets: AgentRow[],
    logger?: Logger,
    opts: { multi?: boolean } = {},
  ): Promise<{
    runs: { run_id: string; agent_id: string; agent_name: string }[];
    reviews: ReviewDto[];
    multi_agent_run_id: string | null;
  }> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const repo = await this.repo.getRepo(pull.repoId);
    if (!repo) throw new NotFoundError('Repo not found');

    // Create the agent_run rows up front so a runId is available IMMEDIATELY —
    // the client persists these in global state and subscribes to the SSE
    // stream. The actual (slow) review runs in the background below.
    // A multi-agent request groups its agent runs under one multi_agent_runs row,
    // created atomically with them (no orphan parent if an insert fails).
    let multiAgentRunId: string | null = null;
    let runIds: string[];
    if (opts.multi) {
      const created = await this.repo.createMultiRunWithAgentRuns({
        workspaceId,
        prId,
        agents: targets.map((a) => ({ agentId: a.id, provider: a.provider, model: a.model })),
      });
      multiAgentRunId = created.multiAgentRunId;
      runIds = created.runIds;
    } else {
      runIds = [];
      for (const agent of targets) {
        runIds.push(
          await this.repo.createAgentRun({
            workspaceId,
            agentId: agent.id,
            prId,
            provider: agent.provider,
            model: agent.model,
            multiAgentRunId: null,
          }),
        );
      }
    }

    const runs = targets.map((agent, i) => ({ run_id: runIds[i]!, agent_id: agent.id, agent_name: agent.name }));
    const jobs = targets.map((agent, i) => ({ agent, runId: runIds[i]! }));

    // Fire-and-forget: the HTTP response returns now with the runIds; reviews
    // are persisted as each agent finishes and the client refetches on SSE done.
    void this.executor.executeRuns(workspaceId, pull, repo, jobs, logger).catch((err) => {
      logger?.error({ prId, err: (err as Error).message }, 'review: background execution crashed');
    });

    return { runs, reviews: [], multi_agent_run_id: multiAgentRunId };
  }

  private publish(runId: string, kind: RunEventKind, msg: string, data?: unknown) {
    return this.container.runBus.publish(runId, kind, msg, data);
  }

  // ===========================================================================
  // Finding actions
  // ===========================================================================

  async actOnFinding(
    workspaceId: string,
    findingId: string,
    action: FindingActionKind,
  ): Promise<{ finding: ReviewDtoFinding }> {
    return actOnFindingImpl(this.repo, workspaceId, findingId, action);
  }

  // ===========================================================================
  // Reads
  // ===========================================================================

  async reviewsForPull(workspaceId: string, prId: string): Promise<ReviewDto[]> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const rows = await this.repo.reviewsForPull(prId);
    const names = new Map<string, string>();
    for (const { review } of rows) {
      if (review.agentId && !names.has(review.agentId)) {
        const a = await this.agents.getById(workspaceId, review.agentId);
        if (a) names.set(review.agentId, a.name);
      }
    }
    return rows.map(({ review, findings }) =>
      reviewToDto(review, findings, review.agentId ? names.get(review.agentId) : null),
    );
  }

  async getRunTrace(runId: string): Promise<RunTrace | undefined> {
    return this.repo.getRunTrace(runId);
  }
}
