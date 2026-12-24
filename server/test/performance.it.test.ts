import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentMetrics, AgentPerf, AgentStats } from '@devdigest/shared';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import { buildApp } from '../src/app.js';
import * as t from '../src/db/schema.js';
import { seed } from '../src/db/seed.js';
import { loadConfig } from '../src/platform/config.js';
import { dockerAvailable, startPg, type PgFixture } from './helpers/pg.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
if (!hasDocker) console.warn('[performance.it] Docker not available — skipping.');

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms);

const METRIC_KEYS: (keyof AgentMetrics)[] = [
  'runs', 'unsuccessful_runs', 'findings_total', 'accepted', 'dismissed', 'pending', 'decisions',
  'accept_rate', 'dismiss_rate', 'findings_without_details', 'avg_findings_per_run', 'total_cost_usd', 'runs_without_cost',
  'avg_cost_usd', 'avg_latency_ms', 'last_run_at', 'findings_by_severity', 'cost_by_model',
];

d('Agent performance (Testcontainers)', () => {
  let pg: PgFixture;
  let app: Awaited<ReturnType<typeof buildApp>>;
  const llm = new MockLLMProvider('openai');
  let workspaceId: string;
  let prId: string;
  let busy: string;
  let accurate: string;
  let idle: string;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [pr] = await pg.handle.db.select().from(t.pullRequests).limit(1);
    workspaceId = pr!.workspaceId;
    prId = pr!.id;
    app = await buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: { git: new MockGitClient(), github: new MockGitHubClient(), llm: { openai: llm } },
    });
  });
  afterAll(async () => {
    await app?.close();
    await pg?.stop();
  });

  beforeEach(async () => {
    await pg.handle.db.delete(t.agentRuns);
    await pg.handle.db.delete(t.agents);
    [busy, accurate, idle] = (await Promise.all(['Busy', 'Accurate', 'Idle'].map(addAgent))) as [string, string, string];
  });

  async function addAgent(name: string): Promise<string> {
    const [row] = await pg.handle.db
      .insert(t.agents)
      .values({ workspaceId, name, provider: 'openai', model: 'gpt-4.1', systemPrompt: 'Review.' })
      .returning({ id: t.agents.id });
    return row!.id;
  }

  async function addRun(
    agentId: string | null,
    ranAt: Date,
    over: { status?: string; costUsd?: number | null; model?: string; accepted?: number; dismissed?: number; pending?: number } = {},
  ) {
    const { status = 'done', costUsd = 0.01, model = 'gpt-4.1', accepted = 0, dismissed = 0, pending = 0 } = over;
    const total = accepted + dismissed + pending;
    const [run] = await pg.handle.db
      .insert(t.agentRuns)
      .values({ workspaceId, agentId, prId, ranAt, status, costUsd, model, provider: 'openai', durationMs: 2000, findingsCount: total })
      .returning({ id: t.agentRuns.id });
    if (total === 0) return;
    const [review] = await pg.handle.db
      .insert(t.reviews)
      .values({ workspaceId, prId, agentId, runId: run!.id, kind: 'review' })
      .returning({ id: t.reviews.id });
    await pg.handle.db.insert(t.findings).values(
      Array.from({ length: total }, (_, i) => ({
        reviewId: review!.id,
        file: 'src/a.ts',
        startLine: 1,
        endLine: 1,
        severity: 'WARNING',
        category: 'bug',
        title: `Finding ${i}`,
        rationale: 'r',
        confidence: 0.9,
        acceptedAt: i < accepted ? new Date() : null,
        dismissedAt: i >= accepted && i < accepted + dismissed ? new Date() : null,
      })),
    );
  }

  async function get<T>(url: string): Promise<T> {
    const res = await app.inject({ method: 'GET', url });
    expect(res.statusCode, res.body).toBe(200);
    return res.json() as T;
  }

  async function addMixedRuns() {
    await addRun(busy, ago(2 * HOUR), { accepted: 1, dismissed: 2, pending: 1 });
    await addRun(busy, ago(3 * HOUR), { model: 'gpt-4o', costUsd: 0.05 });
    await addRun(busy, ago(5 * DAY), { status: 'failed', costUsd: null });
    await addRun(accurate, ago(10 * DAY), { accepted: 6, dismissed: 1, costUsd: 0.2 });
    await addRun(accurate, ago(40 * DAY), { accepted: 5, costUsd: 0.3 });
    await addRun(busy, ago(1 * HOUR), { status: 'running', costUsd: null });
  }

  it.each(['days=1', 'days=30', `from=${ago(12 * DAY).toISOString()}&to=${ago(4 * DAY).toISOString()}`])(
    'every dashboard row equals the Stats of that agent (%s)',
    async (query) => {
      await addMixedRuns();
      const perf = await get<AgentPerf>(`/agents/performance?${query}`);
      expect(perf.agents.map((a) => a.agent_name)).toEqual(['Accurate', 'Busy', 'Idle']);
      for (const row of perf.agents) {
        const stats = await get<AgentStats>(`/agents/${row.agent_id}/stats?${query}`);
        for (const key of METRIC_KEYS) expect(stats[key], `${row.agent_name}.${key}`).toEqual(row[key]);
      }
    },
  );

  it('total cost equals both breakdowns, including runs of deleted agents', async () => {
    await addMixedRuns();
    await addRun(null, ago(2 * DAY), { costUsd: 0.07 });
    const perf = await get<AgentPerf>('/agents/performance?days=30');

    expect(perf.summary).toMatchObject({ runs: 5, runs_without_cost: 1 });
    expect(perf.summary.total_cost_usd).toBeCloseTo(0.33, 10);
    const total = (segments: { value: number }[]) => segments.reduce((n, s) => n + s.value, 0);
    expect(total(perf.cost_by_agent)).toBeCloseTo(0.33, 10);
    expect(total(perf.cost_by_model)).toBeCloseTo(0.33, 10);
    expect(perf.agents.reduce((n, a) => n + a.runs, 0)).toBe(5);
    expect(perf.agents.find((a) => a.agent_id === null)).toMatchObject({ agent_name: 'Deleted agents', runs: 1 });
    expect(perf.runs_series.reduce((n, p) => n + p.value, 0)).toBe(5);
    expect(perf.summary.prev_total_cost_usd).toBeCloseTo(0.3, 10);
  });

  it('picks the most active agent by runs in the period, not by accept rate or history', async () => {
    await addMixedRuns();
    for (let i = 0; i < 5; i += 1) await addRun(accurate, ago((60 + i) * DAY));
    const perf = await get<AgentPerf>('/agents/performance?days=30');
    expect(perf.summary.most_active_agent).toMatchObject({ agent_id: busy, runs: 3 });
    // Pooled: (1 + 6) accepted of (3 + 7) decisions.
    expect(perf.summary).toMatchObject({ avg_accept_rate: 0.7, decisions: 10 });
  });

  it('keeps an agent without runs apart from an empty workspace', async () => {
    const never = await get<AgentPerf>('/agents/performance?days=30');
    expect(never).toMatchObject({ has_runs_outside_period: false, summary: { runs: 0, total_cost_usd: null, most_active_agent: null } });

    await addRun(busy, ago(40 * DAY));
    expect(await get<AgentPerf>('/agents/performance?days=30')).toMatchObject({ has_runs_outside_period: true });

    await addRun(busy, ago(HOUR));
    const perf = await get<AgentPerf>('/agents/performance?days=30');
    expect(perf.agents.find((a) => a.agent_id === idle)).toMatchObject({ runs: 0, accept_rate: null, total_cost_usd: null });
  });

  it('includes a run at `from` and leaves out a run at `to`', async () => {
    const from = ago(6 * DAY);
    const to = ago(4 * DAY);
    await addRun(busy, from);
    await addRun(accurate, to);
    const perf = await get<AgentPerf>(`/agents/performance?from=${from.toISOString()}&to=${to.toISOString()}`);
    expect(perf.summary.runs).toBe(1);
    const stats = (id: string) => get<AgentStats>(`/agents/${id}/stats?from=${from.toISOString()}&to=${to.toISOString()}`);
    expect((await stats(busy)).runs).toBe(1);
    expect((await stats(accurate)).runs).toBe(0);
  });

  it('reads saved data only: no model call and no new run', async () => {
    await addMixedRuns();
    const complete = vi.spyOn(llm, 'complete');
    const structured = vi.spyOn(llm, 'completeStructured');
    const before = await pg.handle.db.$count(t.agentRuns);
    await get('/agents/performance?days=30');
    await get(`/agents/${busy}/stats`);
    expect(await pg.handle.db.$count(t.agentRuns)).toBe(before);
    expect(complete).not.toHaveBeenCalled();
    expect(structured).not.toHaveBeenCalled();
  });

  it('rejects a bad period and an unknown agent', async () => {
    const bad = await app.inject({ method: 'GET', url: '/agents/performance?from=2026-12-01T00:00:00Z' });
    expect(bad.statusCode).toBe(422);
    const missing = await app.inject({ method: 'GET', url: '/agents/00000000-0000-4000-8000-000000000000/stats' });
    expect(missing.statusCode).toBe(404);
  });
});
