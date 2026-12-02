import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type { ApiReview, ApiRunSummary, DevDigestApi } from './api-client.js';
import { fromApiError, resolveAgent, resolvePull, resolveRepo, ToolFailure } from './resolve.js';
import { SEVERITIES, VerdictShape, clip, pendingVerdict, toVerdict } from './verdict.js';

export const SERVER_NAME = 'devdigest-mcp';
export const SERVER_VERSION = '0.1.0';

/**
 * With Tool Search the client only sees these instructions plus tool names
 * until it searches, so they say WHEN to look for DevDigest tools.
 */
export const SERVER_INSTRUCTIONS =
  'DevDigest runs the user\'s own configured AI reviewer agents on GitHub pull requests and returns grounded, ' +
  'line-cited findings. Use these tools when asked to review a PR with a DevDigest agent, to check a PR for critical ' +
  'findings, to look up a repo\'s accepted coding conventions, or to see what a PR can break (get_blast_radius) (flow: list_agents → run_agent_on_pr → get_findings).';

/** Callers listed per symbol in the compact blast output. */
const BLAST_CALLERS_SHOWN = 10;

export interface ServerDeps {
  api: DevDigestApi;
  /** Poll period while a run is in progress. */
  pollIntervalMs?: number;
  /** Injected for tests. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const RepoArg = z
  .string()
  .min(1)
  .max(200)
  .describe('GitHub repo as "owner/name", e.g. "Leed131/dev-digest" (must be imported in DevDigest)');
const PrArg = z.number().int().positive().describe('Pull request number on GitHub, e.g. 3');
const AgentArg = z
  .string()
  .min(1)
  .max(200)
  .describe('Agent name or id from list_agents, e.g. "Security Reviewer"');

function ok(data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data };
}

function fail(message: string, hint: string): CallToolResult {
  return { isError: true, content: [{ type: 'text', text: `${message}\nNext step: ${hint}` }] };
}

/** Run a tool body; ToolFailure / ApiError become actionable isError results. */
async function guarded(api: DevDigestApi, body: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await body();
  } catch (err) {
    if (err instanceof ToolFailure) return fail(err.message, err.hint);
    const mapped = fromApiError(err, api.baseUrl);
    if (mapped) return fail(mapped.message, mapped.hint);
    const msg = err instanceof Error ? err.message : String(err);
    return fail(`devdigest-mcp internal error: ${msg}`, 'Retry once; if it repeats, check the devdigest-mcp stderr log.');
  }
}

const TERMINAL = new Set(['done', 'failed', 'cancelled']);

function latestReview(reviews: ApiReview[], pick: (r: ApiReview) => boolean): ApiReview | undefined {
  return reviews
    .filter((r) => r.kind === 'review' && pick(r))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
}

export function createServer(deps: ServerDeps): McpServer {
  const { api } = deps;
  const pollMs = deps.pollIntervalMs ?? 3000;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());

  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );

  // ---- list_agents --------------------------------------------------------
  server.registerTool(
    'list_agents',
    {
      title: 'List DevDigest reviewer agents',
      description:
        'List the AI reviewer agents configured in DevDigest (name, model, enabled). Call first to pick a valid agent for run_agent_on_pr.',
      inputSchema: {
        include_disabled: z.boolean().optional().describe('Also return disabled agents (default false)'),
      },
      outputSchema: {
        agents: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            description: z.string(),
            model: z.string(),
            enabled: z.boolean(),
            skills: z.number().int().nullable(),
          }),
        ),
        hint: z.string().optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ include_disabled }) =>
      guarded(api, async () => {
        const all = await api.listAgents();
        const agents = all
          .filter((a) => include_disabled || a.enabled)
          .map((a) => ({
            id: a.id,
            name: a.name,
            description: clip(a.description, 160),
            model: `${a.provider}/${a.model}`,
            enabled: a.enabled,
            skills: a.skills_count ?? null,
          }));
        if (agents.length === 0) {
          const hint =
            all.length > 0
              ? 'All agents are disabled. Pass include_disabled: true, or enable one in DevDigest → Agents.'
              : 'No agents configured. Create one in DevDigest → Agents (or run `pnpm db:seed` in server/).';
          return ok({ agents, hint });
        }
        return ok({ agents });
      }),
  );

  // ---- run_agent_on_pr ----------------------------------------------------
  server.registerTool(
    'run_agent_on_pr',
    {
      title: 'Run a DevDigest review on a PR',
      description:
        'Run one DevDigest reviewer agent on a GitHub PR, wait until it finishes, and return the verdict with findings. Costs one LLM run; get the agent name from list_agents.',
      inputSchema: {
        repo: RepoArg,
        pr: PrArg,
        agent: AgentArg,
        timeout_seconds: z
          .number()
          .int()
          .min(10)
          .max(1800)
          .optional()
          .describe('How long to wait for the run (default 600). On timeout, the run keeps going; use get_findings with run_id later.'),
      },
      outputSchema: VerdictShape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async ({ repo, pr, agent, timeout_seconds }, extra) =>
      guarded(api, async () => {
        const r = await resolveRepo(api, repo);
        const pull = await resolvePull(api, r, pr);
        const a = await resolveAgent(api, agent);
        const ctx = { repo: r.full_name, pr: pull.number };

        const started = await api.startReview(pull.id, a.id);
        const runId = started.runs[0]?.run_id;
        if (!runId) {
          throw new ToolFailure('DevDigest did not start a run.', 'Check the DevDigest API log, then retry.');
        }

        const progressToken = extra._meta?.progressToken;
        const deadline = now() + (timeout_seconds ?? 600) * 1000;
        let run: ApiRunSummary | undefined;
        let tick = 0;
        for (;;) {
          const runs = await api.listRuns(pull.id);
          run = runs.find((x) => x.run_id === runId);
          if (run?.status && TERMINAL.has(run.status)) break;
          if (now() >= deadline) {
            return ok(
              pendingVerdict(ctx, run ?? emptyRun(runId, a.name), `Run is still in progress. Call get_findings with run_id "${runId}" in a minute.`),
            );
          }
          if (progressToken !== undefined) {
            tick += 1;
            await extra
              .sendNotification({
                method: 'notifications/progress',
                params: { progressToken, progress: tick, message: `${a.name} is reviewing ${ctx.repo}#${ctx.pr}…` },
              })
              .catch(() => undefined);
          }
          await sleep(pollMs);
        }

        if (run.status !== 'done') {
          return fail(
            `The ${a.name} run on ${ctx.repo}#${ctx.pr} ${run.status}: ${clip(run.error ?? 'no reason recorded', 400)}`,
            'Fix the cause (often a missing API key or model in DevDigest → Settings / Agents) and call run_agent_on_pr again.',
          );
        }
        // The run row flips to done right after the review is persisted; one extra read covers the gap.
        let review = latestReview(await api.listReviews(pull.id), (x) => x.run_id === runId);
        if (!review) {
          await sleep(pollMs);
          review = latestReview(await api.listReviews(pull.id), (x) => x.run_id === runId);
        }
        if (!review) {
          return ok(pendingVerdict(ctx, run, `Run finished but its review is not readable yet. Call get_findings with run_id "${runId}".`));
        }
        return ok(toVerdict(ctx, review, run));
      }),
  );

  // ---- get_findings -------------------------------------------------------
  server.registerTool(
    'get_findings',
    {
      title: 'Get DevDigest findings for a PR',
      description:
        'Get the compact verdict and findings of a finished DevDigest review of a PR (latest run, or a given run_id / agent). Does not start a new review.',
      inputSchema: {
        repo: RepoArg,
        pr: PrArg,
        run_id: z.string().max(100).optional().describe('Run id returned by run_agent_on_pr (default: latest run)'),
        agent: AgentArg.optional().describe('Only the latest review by this agent (name or id)'),
        min_severity: z
          .enum(SEVERITIES)
          .optional()
          .describe('Lowest severity to list (default SUGGESTION = all). Counts always cover all.'),
        limit: z.number().int().min(1).max(50).optional().describe('Max findings to list (default 20)'),
      },
      outputSchema: VerdictShape,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ repo, pr, run_id, agent, min_severity, limit }) =>
      guarded(api, async () => {
        const r = await resolveRepo(api, repo);
        const pull = await resolvePull(api, r, pr);
        const ctx = { repo: r.full_name, pr: pull.number };
        const reviews = await api.listReviews(pull.id);
        const opts = { ...(min_severity ? { minSeverity: min_severity } : {}), ...(limit ? { limit } : {}) };

        if (run_id) {
          const review = latestReview(reviews, (x) => x.run_id === run_id);
          const run = (await api.listRuns(pull.id)).find((x) => x.run_id === run_id);
          if (review) return ok(toVerdict(ctx, review, run, opts));
          if (!run) {
            throw new ToolFailure(
              `Run "${run_id}" does not belong to ${ctx.repo}#${ctx.pr}.`,
              'Omit run_id to get the latest review of this PR, or use the run_id returned by run_agent_on_pr.',
            );
          }
          if (run.status === 'running') {
            return ok(pendingVerdict(ctx, run, 'Run is still in progress. Call get_findings again in ~30 seconds.'));
          }
          return fail(
            `Run "${run_id}" ${run.status ?? 'ended'} without a review: ${clip(run.error ?? 'no reason recorded', 400)}`,
            'Start a new run with run_agent_on_pr after fixing the cause.',
          );
        }

        let review: ApiReview | undefined;
        if (agent) {
          const a = await resolveAgent(api, agent);
          review = latestReview(reviews, (x) => x.agent_id === a.id);
          if (!review) {
            throw new ToolFailure(
              `${a.name} has not reviewed ${ctx.repo}#${ctx.pr} yet.`,
              `Call run_agent_on_pr with agent "${a.name}".`,
            );
          }
        } else {
          review = latestReview(reviews, () => true);
          if (!review) {
            throw new ToolFailure(
              `No finished DevDigest review for ${ctx.repo}#${ctx.pr} yet.`,
              'Call list_agents, then run_agent_on_pr to create one.',
            );
          }
        }
        const run = review.run_id ? (await api.listRuns(pull.id)).find((x) => x.run_id === review.run_id) : undefined;
        return ok(toVerdict(ctx, review, run, opts));
      }),
  );

  // ---- get_conventions ----------------------------------------------------
  server.registerTool(
    'get_conventions',
    {
      title: 'Get repo conventions',
      description:
        "Get a repo's house rules extracted by DevDigest (L02 repo-conventions), each with file:line evidence. Call before writing or reviewing code in that repo.",
      inputSchema: {
        repo: RepoArg,
        status: z
          .enum(['accepted', 'pending', 'all'])
          .optional()
          .describe('accepted = rules a human approved (default); pending = not yet reviewed; all = both (rejected are never returned)'),
      },
      outputSchema: {
        repo: z.string(),
        last_scan_at: z.string().nullable(),
        conventions: z.array(
          z.object({
            rule: z.string(),
            category: z.string(),
            evidence: z.string().describe('file:line'),
            status: z.enum(['accepted', 'pending']),
          }),
        ),
        hint: z.string().optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ repo, status }) =>
      guarded(api, async () => {
        const r = await resolveRepo(api, repo);
        const state = await api.getConventions(r.id);
        const want = status ?? 'accepted';
        const rows = state.conventions.filter(
          (c) => c.status !== 'rejected' && (want === 'all' || c.status === want),
        );
        const conventions = rows.map((c) => ({
          rule: c.rule,
          category: c.category,
          evidence: c.evidence_line ? `${c.evidence_path}:${c.evidence_line}` : c.evidence_path,
          status: c.status as 'accepted' | 'pending',
        }));
        const base = { repo: r.full_name, last_scan_at: state.last_scan_at, conventions };
        if (!state.last_scan_at) {
          return ok({ ...base, hint: 'Conventions were never extracted for this repo. Run "Extract conventions" in DevDigest → repo → Conventions.' });
        }
        if (conventions.length === 0) {
          const pending = state.conventions.filter((c) => c.status === 'pending').length;
          const hint =
            pending > 0 && want === 'accepted'
              ? `No accepted rules yet; ${pending} pending. Call again with status "pending", or accept them in DevDigest → Conventions.`
              : 'No conventions match. Re-run extraction in DevDigest → Conventions.';
          return ok({ ...base, hint });
        }
        return ok(base);
      }),
  );

  // ---- get_blast_radius ---------------------------------------------------
  server.registerTool(
    'get_blast_radius',
    {
      title: 'Get PR blast radius',
      description:
        'Map what a PR can break: changed symbols, ranked callers (file:line), affected endpoints and crons. Call before reviewing or merging a PR that changes shared code.',
      inputSchema: { repo: RepoArg, pr: PrArg },
      outputSchema: {
        repo: z.string(),
        pr: z.number().int(),
        summary: z.string(),
        degraded: z.boolean(),
        reason: z.string().optional(),
        changed_symbols: z.array(z.string()).describe('name (file)'),
        downstream: z.array(
          z.object({
            symbol: z.string(),
            callers: z.array(z.string()).describe('file:line name, clipped'),
            callers_total: z.number().int(),
            endpoints: z.array(z.string()),
            crons: z.array(z.string()),
          }),
        ),
        unattributed_endpoints: z.array(z.string()).optional(),
        hint: z.string().optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ repo, pr }) =>
      guarded(api, async () => {
        const r = await resolveRepo(api, repo);
        const pull = await resolvePull(api, r, pr);
        const blast = await api.getBlastRadius(pull.id);
        const degraded = blast.degraded === true;
        const attributed = new Set(blast.downstream.flatMap((d) => d.endpoints_affected));
        const unattributed = (blast.impacted_endpoints ?? []).filter((e) => !attributed.has(e));
        const out: Record<string, unknown> = {
          repo: r.full_name,
          pr: pull.number,
          summary: blast.summary,
          degraded,
          ...(blast.reason ? { reason: blast.reason } : {}),
          changed_symbols: blast.changed_symbols.map((s) => `${s.name} (${s.file})`),
          downstream: blast.downstream.map((d) => ({
            symbol: d.symbol,
            callers: d.callers.slice(0, BLAST_CALLERS_SHOWN).map((c) => `${c.file}:${c.line} ${c.name}`),
            callers_total: d.callers.length,
            endpoints: d.endpoints_affected,
            crons: d.crons_affected,
          })),
          ...(unattributed.length > 0 ? { unattributed_endpoints: unattributed } : {}),
        };
        if (degraded) {
          out.hint = `Index is degraded (${blast.reason ?? 'unknown'}); resync the repo in DevDigest → Project context.`;
        }
        return ok(out);
      }),
  );

  return server;
}

function emptyRun(runId: string, agentName: string): ApiRunSummary {
  return {
    run_id: runId,
    agent_id: null,
    agent_name: agentName,
    model: null,
    status: 'running',
    error: null,
    duration_ms: null,
    cost_usd: null,
    findings_count: null,
    ran_at: null,
  };
}
