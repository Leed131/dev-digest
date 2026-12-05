import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Review } from '@devdigest/shared';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { waitForPrRuns } from './helpers/runs.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockLLMProvider, MockEmbedder, MockGitClient } from '../src/adapters/mocks.js';
import * as t from '../src/db/schema.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

const DIFF = `diff --git a/src/config.ts b/src/config.ts
--- a/src/config.ts
+++ b/src/config.ts
@@ -10,3 +10,4 @@
   port: 3000,
+  stripeKey: "sk_live_xxx",
   redisUrl: x,`;
const EMPTY: Review = { verdict: 'approve', summary: 'ok', score: 100, findings: [] };
const FILES = {
  'docs/invariants.md': '# Invariants\nmodule api/ must not import db/ directly',
  'specs/skill-doc.md': '# Skill doc',
};

d('project context in a review run (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let n = 0;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  async function setup(opts: { files?: Record<string, string>; branches?: Record<string, string>; base?: string }) {
    const llm = new MockLLMProvider('openai', { structured: EMPTY });
    const git = new MockGitClient({ diff: DIFF, files: opts.files ?? FILES, branches: opts.branches });
    const app = await buildApp({
      config: config(),
      db: pg.handle.db,
      overrides: { embedder: new MockEmbedder(), git, llm: { openai: llm } },
    });
    const db = pg.handle.db;
    const name = `pc-${++n}`;
    const [repo] = await db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name, fullName: `acme/${name}` })
      .returning();
    const [pr] = await db
      .insert(t.pullRequests)
      .values({
        workspaceId, repoId: repo!.id, number: 1, title: 'T', author: 'a', branch: 'feat/x',
        base: opts.base ?? 'main', headSha: 'a1b2c3d4', additions: 1, deletions: 0, filesCount: 1, status: 'needs_review',
      })
      .returning();
    await db.insert(t.prFiles).values({
      prId: pr!.id, path: 'src/config.ts', additions: 1, deletions: 0,
      patch: '@@ -10,3 +10,4 @@\n   port: 3000,\n+  stripeKey: "sk_live_xxx",\n   redisUrl: x,',
    });
    const agent = (
      await app.inject({
        method: 'POST', url: '/agents',
        payload: { name: `A${n}`, provider: 'openai', model: 'gpt-4.1', system_prompt: 'sec' },
      })
    ).json();
    return { app, llm, git, pr: pr!, agentId: agent.id as string };
  }

  async function review(app: FastifyInstance, prId: string, agentId: string) {
    const res = await app.inject({ method: 'POST', url: `/pulls/${prId}/review`, payload: { agentId } });
    const runId = res.json().runs[0].run_id as string;
    await waitForPrRuns(pg.handle.db, prId, { expected: 1 });
    // The run row turns `done` before the run_traces document is written
    // (run-executor saves the trace right after completeAgentRun), so on a slow
    // runner the first GET can land in between. Poll for the trace itself.
    const deadline = Date.now() + 10_000;
    for (;;) {
      const res = await app.inject({ method: 'GET', url: `/runs/${runId}/trace` });
      if (res.statusCode === 200 || Date.now() > deadline) return res.json();
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  const promptOf = (llm: MockLLMProvider) =>
    JSON.stringify(llm.calls.filter((c) => c.method === 'completeStructured').map((c) => (c.req as { messages: unknown }).messages));
  const callCount = (llm: MockLLMProvider) => llm.calls.filter((c) => c.method !== 'listModels').length;

  it('attaches agent docs before skill docs, de-duplicated, with one LLM-call shape (AC-9, AC-10, AC-14, AC-15, AC-19)', async () => {
    const base = await setup({});
    const baseTrace = await review(base.app, base.pr.id, base.agentId);
    expect(baseTrace.specs_read).toEqual([]);
    expect(promptOf(base.llm)).not.toContain('## Project context');
    const baselineCalls = callCount(base.llm);

    const x = await setup({});
    const [skill] = await pg.handle.db
      .insert(t.skills)
      .values({ workspaceId, name: 'Sk', description: '', type: 'custom', source: 'manual', body: 'rule', contextDocs: ['specs/skill-doc.md', 'docs/invariants.md'] })
      .returning();
    await x.app.inject({ method: 'POST', url: `/agents/${x.agentId}/skills`, payload: { links: [{ skill_id: skill!.id, enabled: true }] } });
    await x.app.inject({ method: 'PUT', url: `/agents/${x.agentId}/context-docs`, payload: { paths: ['docs/invariants.md'] } });
    const trace = await review(x.app, x.pr.id, x.agentId);

    expect(trace.specs_read.map((s: { path: string; source: string; status: string }) => [s.path, s.source, s.status])).toEqual([
      ['docs/invariants.md', 'agent', 'read'],
      ['specs/skill-doc.md', 'skill', 'read'],
    ]);
    expect(trace.specs_read[0].tokens).toBeGreaterThan(0);
    const prompt = promptOf(x.llm);
    expect(prompt).toContain('## Project context');
    expect(prompt.indexOf('docs/invariants.md')).toBeLessThan(prompt.indexOf('specs/skill-doc.md'));
    expect(prompt.split('must not import db/ directly').length - 1).toBe(1);
    expect(x.git.resolvedBranches).toContain('main'); // pull.base, not the default branch
    expect(trace.log.some((l: { msg: string }) => /^Project context: 2 doc\(s\)/.test(l.msg))).toBe(true);
    // Context adds no LLM call of its own.
    expect(callCount(x.llm)).toBe(baselineCalls);
  });

  it('a missing path or base branch is unavailable with a warning and the run still completes (AC-16, AC-27)', async () => {
    const x = await setup({ branches: { main: 'c'.repeat(40) } });
    await x.app.inject({ method: 'PUT', url: `/agents/${x.agentId}/context-docs`, payload: { paths: ['docs/gone.md', 'docs/invariants.md'] } });
    const trace = await review(x.app, x.pr.id, x.agentId);
    expect(trace.specs_read.map((s: { status: string }) => s.status)).toEqual(['unavailable', 'read']);
    expect(trace.log.some((l: { msg: string }) => l.msg.startsWith('Warning: project context docs/gone.md unavailable'))).toBe(true);

    const y = await setup({ branches: { main: 'c'.repeat(40) }, base: 'release/1' });
    await y.app.inject({ method: 'PUT', url: `/agents/${y.agentId}/context-docs`, payload: { paths: ['docs/invariants.md'] } });
    const t2 = await review(y.app, y.pr.id, y.agentId);
    expect(t2.specs_read[0].status).toBe('unavailable');
    expect(promptOf(y.llm)).not.toContain('## Project context');
  });

  it('never writes document text to the persisted log (AC-15)', async () => {
    const x = await setup({});
    await x.app.inject({ method: 'PUT', url: `/agents/${x.agentId}/context-docs`, payload: { paths: ['docs/invariants.md'] } });
    const trace = await review(x.app, x.pr.id, x.agentId);
    expect(JSON.stringify(trace.log)).not.toContain('must not import db');
  });
});
