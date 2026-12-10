/**
 * L06 Eval Pipeline — integration (Testcontainers Postgres, stub LLM).
 * Migrations apply, eval routes answer, a run stores dataset version / config /
 * model and keeps its snapshot when cases change afterwards. Skipped without Docker.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Review } from '@devdigest/shared';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { seedEvalCases } from '../src/db/seed-evals.js';
import { MockLLMProvider, MockEmbedder, MockGitClient } from '../src/adapters/mocks.js';
import * as t from '../src/db/schema.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
if (!hasDocker) console.warn('[evals.it] Docker not available — skipping.');

const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

const DIFF = `diff --git a/src/config.ts b/src/config.ts
--- a/src/config.ts
+++ b/src/config.ts
@@ -10,3 +10,4 @@
   port: 3000,
+  stripeKey: "sk_live_xxx",
   redisUrl: x,`;

/** The stub model always reports src/config.ts:11 (+ one hallucinated line). */
const STUB_REVIEW: Review = {
  verdict: 'request_changes',
  summary: 'stub',
  score: 40,
  findings: [
    {
      id: 'a', severity: 'CRITICAL', category: 'security', title: 'Hardcoded Stripe secret key',
      file: 'src/config.ts', start_line: 11, end_line: 11, rationale: 'r', confidence: 0.9, kind: 'finding',
    },
    {
      id: 'b', severity: 'WARNING', category: 'bug', title: 'phantom',
      file: 'src/config.ts', start_line: 999, end_line: 999, rationale: 'r', confidence: 0.4, kind: 'finding',
    },
  ],
};

async function waitRun(app: Awaited<ReturnType<typeof buildApp>>, id: string) {
  for (let i = 0; i < 100; i++) {
    const r = (await app.inject({ method: 'GET', url: `/eval-runs/${id}` })).json();
    if (r.status !== 'running') return r;
    await new Promise((res) => setTimeout(res, 50));
  }
  throw new Error('eval run did not finish');
}

d('L06 Eval Pipeline (Testcontainers pg)', () => {
  let pg: PgFixture;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let workspaceId: string;
  let agentId: string;
  let findingId: string;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
    const [agent] = await pg.handle.db.select().from(t.agents).where(eq(t.agents.name, 'Security Reviewer'));
    agentId = agent!.id;

    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: 'payments', fullName: 'acme/payments' })
      .returning();
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({
        workspaceId, repoId: repo!.id, number: 7, title: 'Add Stripe', author: 'dev', branch: 'f',
        base: 'main', headSha: 'abc', additions: 1, deletions: 0, filesCount: 1, status: 'needs_review',
      })
      .returning();
    const [review] = await pg.handle.db
      .insert(t.reviews)
      .values({ workspaceId, prId: pr!.id, agentId, kind: 'review', verdict: 'request_changes', summary: 's', score: 40, model: 'gpt-4.1' })
      .returning();
    const [finding] = await pg.handle.db
      .insert(t.findings)
      .values({
        reviewId: review!.id, file: 'src/config.ts', startLine: 11, endLine: 11, severity: 'CRITICAL',
        category: 'security', title: 'Hardcoded Stripe secret key', rationale: 'r', confidence: 0.95,
      })
      .returning();
    findingId = finding!.id;

    app = await buildApp({
      config: config(),
      db: pg.handle.db,
      overrides: {
        embedder: new MockEmbedder(),
        git: new MockGitClient({ diff: DIFF }),
        llm: { openai: new MockLLMProvider('openai', { structured: STUB_REVIEW }) },
      },
    });
  });
  afterAll(async () => {
    await app?.close();
    await pg?.stop();
  });

  it('migrations created the eval tables', async () => {
    const rows = await pg.handle.db.execute(
      "select table_name from information_schema.tables where table_name in ('eval_cases','eval_runs','eval_run_results') order by 1",
    );
    expect(rows.map((r) => (r as { table_name: string }).table_name)).toEqual([
      'eval_cases', 'eval_run_results', 'eval_runs',
    ]);
  });

  it('finding → preview → save: unjudged is rejected, accepted becomes must_find, duplicate is 409', async () => {
    const unjudged = await app.inject({ method: 'POST', url: `/findings/${findingId}/eval-case/preview` });
    expect(unjudged.statusCode).toBe(422);

    await app.inject({ method: 'POST', url: `/findings/${findingId}/accept` });
    const preview = await app.inject({ method: 'POST', url: `/findings/${findingId}/eval-case/preview` });
    expect(preview.statusCode).toBe(200);
    const draft = preview.json();
    expect(draft.agent_id).toBe(agentId);
    expect(draft.case.expectations[0]).toMatchObject({ kind: 'must_find', file: 'src/config.ts', start_line: 11 });
    // preview persisted nothing
    expect((await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-cases` })).json()).toHaveLength(0);

    const created = await app.inject({
      method: 'POST',
      url: `/agents/${agentId}/eval-cases`,
      payload: { ...draft.case, input_diff: 'client-sent diff is ignored' },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().input_diff).toContain('sk_live_xxx');
    const dup = await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-cases`, payload: draft.case });
    expect(dup.statusCode).toBe(409);
  });

  it('a run stores config + dataset version, scores mechanically and keeps its snapshot', async () => {
    await seedEvalCases(pg.handle.db);
    const started = await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} });
    expect(started.statusCode).toBe(202);
    const run0 = started.json();
    expect(run0).toMatchObject({ status: 'running', model: 'gpt-4.1', provider: 'openai', prompt_version: 1 });
    expect(run0.dataset_version).toMatch(/^[0-9a-f]{8}$/);

    // edit a case while the run is in flight → must not leak into this run
    const cases = (await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-cases` })).json();
    const stripe = cases.find((c: { name: string }) => c.name === 'hardcoded-stripe-secret-key');
    await app.inject({
      method: 'PATCH',
      url: `/eval-cases/${stripe.id}`,
      payload: { expectations: [{ kind: 'must_find', file: 'src/config.ts', start_line: 500, end_line: 500 }] },
    });

    const run = await waitRun(app, run0.id);
    expect(run.status).toBe('succeeded');
    expect(run.config.system_prompt).toContain('security-focused');
    expect(run.cases_snapshot).toHaveLength(10); // 1 from the finding + 9 curated
    const snapCase = run.cases_snapshot.find((c: { name: string }) => c.name === 'hardcoded-stripe-secret-key');
    expect(snapCase.expectations[0].start_line).toBe(11); // the pre-edit expectation
    const r = run.results.find((x: { case_name: string }) => x.case_name === 'hardcoded-stripe-secret-key');
    expect(r.status).toBe('passed');
    expect(run.metrics.invalid_citations).toBeGreaterThan(0); // the phantom line 999 everywhere
    expect(run.metrics.recall).toBeGreaterThan(0);
    expect(run.metrics.recall).toBeLessThan(1);

    const second = (await app.inject({ method: 'POST', url: `/agents/${agentId}/eval-runs`, payload: {} })).json();
    const run2 = await waitRun(app, second.id);
    expect(run2.dataset_version).not.toBe(run.dataset_version);

    const history = (await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-runs` })).json();
    expect(history.map((h: { id: string }) => h.id)).toEqual([run2.id, run.id]);

    const dash = (await app.inject({ method: 'GET', url: '/eval/dashboard' })).json();
    const row = dash.agents.find((a: { agent_id: string }) => a.agent_id === agentId);
    expect(row.last_run.id).toBe(run2.id);
    expect(dash.recent_runs[0].agent_name).toBe('Security Reviewer');
  });

  it('promote restores the prompt from a run as a new agent version', async () => {
    const [run] = (await app.inject({ method: 'GET', url: `/agents/${agentId}/eval-runs` })).json();
    await app.inject({ method: 'PUT', url: `/agents/${agentId}`, payload: { system_prompt: 'bad prompt' } });
    const res = await app.inject({ method: 'POST', url: `/eval-runs/${run.id}/promote` });
    expect(res.statusCode).toBe(200);
    const agent = (await app.inject({ method: 'GET', url: `/agents/${agentId}` })).json();
    expect(agent.system_prompt).toContain('security-focused');
    expect(agent.version).toBe(3);
  });

  it('a run on an agent with no active cases is 422', async () => {
    const other = (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name: 'Empty', provider: 'openai', model: 'gpt-4.1', system_prompt: 'x' },
      })
    ).json();
    const res = await app.inject({ method: 'POST', url: `/agents/${other.id}/eval-runs`, payload: {} });
    expect(res.statusCode).toBe(422);
  });
});
