/**
 * Eval Pipeline — application service. Orchestrates cases, runs, dashboard.
 * DB access goes through EvalsRepository (own tables) and the container's
 * shared repositories (agents, reviews); the LLM only through the container.
 */
import {
  EvalCaseUpsert,
  type EvalCaseDraft,
  type EvalCaseListItem,
  type EvalCaseRecord,
  type EvalCaseUpsertBody,
  type EvalPipelineDashboard,
  type EvalRunConfig,
  type EvalRunDetail,
  type EvalRunSummary,
  type Provider,
  type RunAllEvalsResult,
  type StartEvalRunBody,
} from '@devdigest/shared';
import { reviewPullRequest } from '@devdigest/reviewer-core';
import type { Container } from '../../platform/container.js';
import { AppError, NotFoundError, ValidationError } from '../../platform/errors.js';
import { parseUnifiedDiff } from '../../adapters/git/diff-parser.js';
import { loadDiff } from '../reviews/diff-loader.js';
import type { Logger } from '../reviews/run-executor.js';
import { resolveSkillBodies } from '../_shared/skill-bodies.js';
import { buildCaseDraft } from './case-draft.js';
import { buildSnapshot, datasetVersion } from './dataset.js';
import { EvalsRepository, type EvalCaseRow } from './repository.js';
import { toCaseRecord, toCaseSnapshot, toRunDetail, toRunSummary } from './mappers.js';
import { EvalRunner } from './runner.js';
import {
  EVAL_MAX_CASES_PER_RUN,
  EVAL_RECENT_RUNS,
  EVAL_STALE_RUN_MS,
  EVAL_TREND_POINTS,
} from './constants.js';

export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super('conflict', message, 409, details);
  }
}

export interface EvalsServiceOptions {
  /** Await the run instead of firing it in the background (tests). */
  awaitRuns?: boolean;
  logger?: Logger;
}

export class EvalsService {
  private repo: EvalsRepository;

  constructor(
    private container: Container,
    private opts: EvalsServiceOptions = {},
  ) {
    this.repo = new EvalsRepository(container.db);
  }

  private async agentOrThrow(workspaceId: string, agentId: string) {
    const agent = await this.container.agentsRepo.getById(workspaceId, agentId);
    if (!agent) throw new NotFoundError('Agent not found');
    return agent;
  }

  // ---------------------------------------------------------------- cases

  /** Build (do not save) a case from an accepted / dismissed finding. */
  async previewFromFinding(workspaceId: string, findingId: string): Promise<EvalCaseDraft> {
    const reviews = this.container.reviewRepo;
    const ctx = await reviews.findingContext(findingId);
    if (!ctx || ctx.pull.workspaceId !== workspaceId) throw new NotFoundError('Finding not found');
    const agentId = ctx.review.agentId;
    if (!agentId) throw new ValidationError('This finding was not produced by a reviewer agent');
    const agent = await this.agentOrThrow(workspaceId, agentId);
    const repoRow = await reviews.getRepo(ctx.pull.repoId);
    if (!repoRow) throw new NotFoundError('Repository not found');
    const diff = await loadDiff(this.container, reviews, workspaceId, ctx.pull, repoRow);

    const draft = buildCaseDraft(ctx.finding, diff, {
      review_id: ctx.review.id,
      pr_number: ctx.pull.number,
      repo: `${repoRow.owner}/${repoRow.name}`,
    });
    const existing = await this.repo.findCaseBySource(agent.id, findingId);
    draft.case.name = await this.uniqueName(agent.id, draft.case.name);
    return {
      agent_id: agent.id,
      agent_name: agent.name,
      case: draft.case,
      source: draft.source,
      existing_case_id: existing?.id ?? null,
    };
  }

  private async uniqueName(agentId: string, base: string): Promise<string> {
    let name = base;
    for (let i = 2; await this.repo.findCaseByName(agentId, name); i += 1) name = `${base}-${i}`;
    return name;
  }

  async listCases(workspaceId: string, agentId: string): Promise<EvalCaseListItem[]> {
    await this.agentOrThrow(workspaceId, agentId);
    const [cases, runs] = await Promise.all([
      this.repo.listCases(workspaceId, agentId),
      this.repo.listRuns(workspaceId, agentId, 20),
    ]);
    // Latest finished result per case, from suite or single-case runs.
    const finished = runs.filter((r) => r.status === 'succeeded');
    const results = await this.repo.listResultsForRuns(finished.map((r) => r.id));
    const runAt = new Map(finished.map((r) => [r.id, r.ranAt]));
    const latest = new Map<string, (typeof results)[number]>();
    for (const r of results) {
      const prev = latest.get(r.caseId);
      if (!prev || runAt.get(r.runId)! > runAt.get(prev.runId)!) latest.set(r.caseId, r);
    }
    return cases.map((row) => {
      const rec = toCaseRecord(row);
      const last = latest.get(row.id);
      return {
        ...rec,
        last_result: last
          ? {
              run_id: last.runId,
              status: last.status,
              expected: rec.expectations.filter((e) => e.kind === 'must_find').length,
              got: (last.findings as unknown[]).length,
              ran_at: runAt.get(last.runId)!.toISOString(),
              cost_usd: last.costUsd,
              duration_ms: last.durationMs,
            }
          : null,
      };
    });
  }

  async createCase(
    workspaceId: string,
    agentId: string,
    body: EvalCaseUpsertBody,
  ): Promise<EvalCaseRecord> {
    const agent = await this.agentOrThrow(workspaceId, agentId);
    const input = EvalCaseUpsert.parse(body);
    let inputDiff = input.input_diff;
    let source = null;
    if (input.source_finding_id) {
      const dup = await this.repo.findCaseBySource(agent.id, input.source_finding_id);
      if (dup) throw new ConflictError('An eval case already exists for this finding', { case_id: dup.id });
      // AC-8: never trust a client diff for finding-based cases — rebuild it.
      const draft = await this.previewFromFinding(workspaceId, input.source_finding_id);
      if (draft.agent_id !== agent.id) throw new ValidationError('Finding belongs to another agent');
      inputDiff = draft.case.input_diff;
      source = draft.source;
    }
    if (await this.repo.findCaseByName(agent.id, input.name)) {
      throw new ConflictError(`An eval case named '${input.name}' already exists`);
    }
    const row = await this.repo.insertCase({
      workspaceId,
      ownerKind: 'agent',
      ownerId: agent.id,
      name: input.name,
      inputDiff,
      expectedOutput: input.expectations,
      inputMeta: source ? { source } : null,
      notes: input.notes ?? null,
      status: input.status,
      sourceFindingId: input.source_finding_id ?? null,
    });
    return toCaseRecord(row);
  }

  async updateCase(
    workspaceId: string,
    caseId: string,
    body: Partial<EvalCaseUpsertBody>,
  ): Promise<EvalCaseRecord> {
    const existing = await this.repo.getCase(workspaceId, caseId);
    if (!existing) throw new NotFoundError('Eval case not found');
    const merged = EvalCaseUpsert.parse({
      name: body.name ?? existing.name,
      // Finding-based cases keep the server-built diff.
      input_diff: existing.sourceFindingId ? existing.inputDiff : (body.input_diff ?? existing.inputDiff),
      expectations: body.expectations ?? existing.expectedOutput ?? [],
      status: body.status ?? existing.status,
      source_finding_id: existing.sourceFindingId,
      notes: body.notes === undefined ? existing.notes : body.notes,
    });
    if (merged.name !== existing.name && (await this.repo.findCaseByName(existing.ownerId, merged.name))) {
      throw new ConflictError(`An eval case named '${merged.name}' already exists`);
    }
    const row = await this.repo.updateCase(workspaceId, caseId, {
      name: merged.name,
      inputDiff: merged.input_diff,
      expectedOutput: merged.expectations,
      status: merged.status,
      notes: merged.notes ?? null,
    });
    return toCaseRecord(row!);
  }

  async deleteCase(workspaceId: string, caseId: string): Promise<void> {
    if (!(await this.repo.deleteCase(workspaceId, caseId))) throw new NotFoundError('Eval case not found');
  }

  // ---------------------------------------------------------------- runs

  async startRun(
    workspaceId: string,
    agentId: string,
    body: StartEvalRunBody = {},
  ): Promise<EvalRunSummary> {
    const agent = await this.agentOrThrow(workspaceId, agentId);
    const scope = body.scope ?? 'suite';
    if (scope === 'case' && !body.case_id) throw new ValidationError('case_id is required for a case run');
    // Reap runs orphaned by a crash so they do not block a new run forever.
    await this.repo.failStaleRuns(new Date(Date.now() - EVAL_STALE_RUN_MS));
    if (await this.repo.runningRunFor(agent.id)) {
      throw new ConflictError('An eval run is already running for this agent');
    }
    const linked = await this.container.agentsRepo.linkedSkills(agent.id);
    const enabled = linked.filter((l) => l.skill.enabled);
    const config: EvalRunConfig = {
      provider: agent.provider,
      model: agent.model,
      system_prompt: agent.systemPrompt,
      strategy: 'single-pass',
      prompt_version: agent.version,
      skills: enabled.map((l) => ({ id: l.skill.id, name: l.skill.name, version: l.skill.version })),
    };

    const run = await this.repo.createRunWithSnapshot(
      workspaceId,
      agent.id,
      scope === 'case' ? (body.case_id ?? null) : null,
      (rows: EvalCaseRow[]) => {
        // Throwing here rolls the transaction back: no run row is left behind.
        const snapshot = buildSnapshot(rows.map(toCaseSnapshot));
        if (snapshot.length === 0) throw new ValidationError('The agent has no active eval cases');
        if (snapshot.length > EVAL_MAX_CASES_PER_RUN) {
          throw new ValidationError(`At most ${EVAL_MAX_CASES_PER_RUN} cases per run`);
        }
        return {
          workspaceId,
          ownerKind: 'agent',
          ownerId: agent.id,
          scope,
          status: 'running',
          datasetVersion: datasetVersion(snapshot),
          promptVersion: agent.version,
          provider: agent.provider,
          model: agent.model,
          configSnapshot: config,
          casesSnapshot: snapshot,
          casesTotal: snapshot.length,
        };
      },
    );

    const runner = new EvalRunner({
      store: this.repo,
      llm: (p) => this.container.llm(p as Provider),
      review: reviewPullRequest,
      parseDiff: parseUnifiedDiff,
      logger: this.opts.logger,
    });
    const job = runner.execute(run.id, resolveSkillBodies(linked)).catch(async (err) => {
      this.opts.logger?.error({ runId: run.id, err: (err as Error).message }, 'eval: run crashed');
      await this.repo
        .completeRun(run.id, { status: 'failed', error: (err as Error).message, finishedAt: new Date() })
        .catch(() => undefined);
    });
    if (this.opts.awaitRuns) await job;
    const fresh = this.opts.awaitRuns ? await this.repo.getRunById(run.id) : run;
    return toRunSummary(fresh!, agent.name);
  }

  async getRun(workspaceId: string, runId: string): Promise<EvalRunDetail> {
    const run = await this.repo.getRun(workspaceId, runId);
    if (!run) throw new NotFoundError('Eval run not found');
    const [results, agent] = await Promise.all([
      this.repo.listResults(run.id),
      this.container.agentsRepo.getById(workspaceId, run.ownerId),
    ]);
    return toRunDetail(run, results, agent?.name);
  }

  async listRuns(workspaceId: string, agentId: string): Promise<EvalRunSummary[]> {
    const agent = await this.agentOrThrow(workspaceId, agentId);
    const rows = await this.repo.listRuns(workspaceId, agent.id);
    return rows.map((r) => toRunSummary(r, agent.name));
  }

  /** Restore the agent's prompt + model from a run's config snapshot (new agent version). */
  async promote(workspaceId: string, runId: string): Promise<{ agent_id: string; version: number }> {
    const run = await this.repo.getRun(workspaceId, runId);
    if (!run) throw new NotFoundError('Eval run not found');
    const detail = toRunDetail(run, []);
    const updated = await this.container.agentsRepo.update(workspaceId, run.ownerId, {
      systemPrompt: detail.config.system_prompt,
      model: detail.config.model,
      provider: detail.config.provider as Provider,
    });
    if (!updated) throw new NotFoundError('Agent not found');
    return { agent_id: updated.id, version: updated.version };
  }

  // ---------------------------------------------------------------- dashboard

  async dashboard(workspaceId: string): Promise<EvalPipelineDashboard> {
    await this.repo.failStaleRuns(new Date(Date.now() - EVAL_STALE_RUN_MS));
    const [agents, counts] = await Promise.all([
      this.container.agentsRepo.list(workspaceId),
      this.repo.activeCaseCounts(workspaceId),
    ]);
    const names = new Map(agents.map((a) => [a.id, a.name]));
    const runs = await this.repo.listSuiteRunsForAgents(
      workspaceId,
      agents.map((a) => a.id),
    );
    const byAgent = new Map<string, typeof runs>();
    for (const r of runs) byAgent.set(r.ownerId, [...(byAgent.get(r.ownerId) ?? []), r]);

    const overview = agents
      .filter((a) => (counts.get(a.id) ?? 0) > 0 || byAgent.has(a.id))
      .map((a) => {
        const own = byAgent.get(a.id) ?? [];
        const finished = own.filter((r) => r.status === 'succeeded');
        return {
          agent_id: a.id,
          name: a.name,
          model: a.model,
          cases_active: counts.get(a.id) ?? 0,
          last_run: own[0] ? toRunSummary(own[0], a.name) : null,
          recall_trend: finished
            .slice(0, EVAL_TREND_POINTS)
            .reverse()
            .map((r) => r.recall),
        };
      })
      .sort((x, y) => (y.last_run?.started_at ?? '').localeCompare(x.last_run?.started_at ?? ''));

    return {
      agents: overview,
      recent_runs: runs.slice(0, EVAL_RECENT_RUNS).map((r) => toRunSummary(r, names.get(r.ownerId))),
    };
  }

  async runAll(workspaceId: string): Promise<RunAllEvalsResult> {
    const agents = await this.container.agentsRepo.list(workspaceId);
    const counts = await this.repo.activeCaseCounts(workspaceId);
    const result: RunAllEvalsResult = { started: [], skipped: [] };
    for (const a of agents) {
      if ((counts.get(a.id) ?? 0) === 0) continue;
      try {
        const run = await this.startRun(workspaceId, a.id, { scope: 'suite' });
        result.started.push({ agent_id: a.id, run_id: run.id });
      } catch (err) {
        result.skipped.push({ agent_id: a.id, reason: (err as Error).message });
      }
    }
    return result;
  }
}
