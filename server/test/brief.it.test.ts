import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { AuthProvider, AuthUser, AuthWorkspace, LLMProvider } from '@devdigest/shared';
import { PrBriefRecord } from '@devdigest/shared';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockEmbedder, MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import * as t from '../src/db/schema.js';
import type { BlastResult, RepoIntel } from '../src/modules/repo-intel/types.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

const DIFF = 'diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,2 +1,3 @@\n a\n+b\n c';
const NO_PR = '00000000-0000-4000-8000-000000000000';

class FixedAuthProvider implements AuthProvider {
  constructor(private user: AuthUser, private workspace: AuthWorkspace) {}
  async currentUser(): Promise<AuthUser> {
    return this.user;
  }
  async currentWorkspace(): Promise<AuthWorkspace> {
    return this.workspace;
  }
}

const BLAST: BlastResult = {
  changedSymbols: [{ file: 'src/a.ts', name: 'doIt', kind: 'function' }],
  callers: [{ file: 'src/api.ts', symbol: 'handler', viaSymbol: 'doIt', line: 12, rank: 0.7 }],
  impactedEndpoints: [],
  degraded: false,
};
const intel = (blast: BlastResult = BLAST) => ({ getBlastRadius: async () => blast }) as unknown as RepoIntel;

const GOOD = {
  summary: 'Adds a helper to src/a.ts.',
  risks: [
    {
      kind: 'compatibility',
      title: 'Handler may break',
      explanation: 'handler calls doIt',
      severity: 'medium',
      file_refs: [{ file: 'b/src/API.ts', start_line: 12, end_line: null }, { file: 'ghost.ts', start_line: null, end_line: null }],
    },
    { kind: 'x', title: 'Only a ghost', explanation: '', severity: 'low', file_refs: [{ file: 'ghost.ts', start_line: null, end_line: null }] },
  ],
  review_focus: [{ file: 'src/a.ts', line: 2, reason: 'new code' }, { file: 'ghost.ts', line: 1, reason: 'x' }],
};

d('PR brief routes (Testcontainers pg)', () => {
  let pg: PgFixture;
  let wsA: string;
  let wsB: string;
  let userB: { id: string; email: string; name: string };
  let repoId: string;
  let n = 100;

  /** An LLM that counts calls and can be told to fail or to throw on any use. */
  function makeLlm(fixture: unknown = GOOD) {
    const mock = new MockLLMProvider('openai', { structuredBySchema: { pr_brief: fixture } });
    const state = { fail: false, forbid: false };
    const llm = {
      id: 'openai',
      listModels: () => mock.listModels(),
      complete: (r: never) => mock.complete(r),
      embed: (x: string[]) => mock.embed(x),
      completeStructured: async (req: never) => {
        if (state.forbid) throw new Error('LLM must not be called');
        if (state.fail) {
          mock.calls.push({ method: 'completeStructured', req });
          throw new Error('503 upstream unavailable');
        }
        return mock.completeStructured(req);
      },
    } as unknown as LLMProvider;
    const calls = () => mock.calls.filter((c) => c.method === 'completeStructured');
    return { llm, state, calls };
  }

  async function app(llm: LLMProvider, extra: Record<string, unknown> = {}): Promise<FastifyInstance> {
    return buildApp({
      config: config(),
      db: pg.handle.db,
      overrides: {
        embedder: new MockEmbedder(),
        git: new MockGitClient({ diff: DIFF }),
        llm: { openai: llm, openrouter: llm, anthropic: llm },
        repoIntel: intel(),
        ...extra,
      },
    });
  }

  async function makePr(opts: { files?: string[]; status?: string; head?: string; ws?: string } = {}) {
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({
        workspaceId: opts.ws ?? wsA,
        repoId,
        number: n++,
        title: 'Add helper',
        author: 'a',
        branch: 'feat/x',
        base: 'main',
        headSha: opts.head ?? 'head-1',
        body: 'Adds a helper.',
        status: opts.status ?? 'needs_review',
      })
      .returning();
    const files = opts.files ?? ['src/a.ts'];
    if (files.length) {
      await pg.handle.db.insert(t.prFiles).values(files.map((path) => ({ prId: pr!.id, path, additions: 2, deletions: 1 })));
    }
    return pr!.id;
  }

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [a] = await pg.handle.db.select().from(t.workspaces);
    wsA = a!.id;
    const [b] = await pg.handle.db.insert(t.workspaces).values({ name: 'Other' }).returning();
    wsB = b!.id;
    const [u] = await pg.handle.db.insert(t.users).values({ email: 'brief-intruder@example.test', name: 'Intruder' }).returning();
    userB = { id: u!.id, email: u!.email, name: u!.name };
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId: wsA, owner: 'acme', name: 'brief', fullName: 'acme/brief' })
      .returning();
    repoId = repo!.id;
  }, 120_000);
  afterAll(async () => {
    await pg?.stop();
  });

  it('AC-2: GET without a brief is null and makes zero LLM calls (the LLM throws on any use)', async () => {
    const { llm, state, calls } = makeLlm();
    state.forbid = true;
    const a = await app(llm);
    const prId = await makePr();
    const res = await a.inject({ method: 'GET', url: `/pulls/${prId}/brief` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toBeNull();
    expect(calls()).toHaveLength(0);
    await a.close();
  });

  it('AC-12/22/26/27: POST makes exactly one call, stores every field, grounds refs; GET returns it with no new call', async () => {
    const { llm, calls } = makeLlm();
    const a = await app(llm);
    const prId = await makePr();
    const res = await a.inject({ method: 'POST', url: `/pulls/${prId}/brief` });
    expect(res.statusCode).toBe(200);
    const rec = PrBriefRecord.parse(res.json());
    expect(calls()).toHaveLength(1);
    expect(calls()[0]!.req).toMatchObject({ maxRetries: 0, transportRetries: 0, maxTokens: 1500, timeoutMs: 60_000, model: 'gpt-4.1' });
    expect(rec).toMatchObject({
      pr_id: prId, stale: false, head_sha: 'head-1', provider: 'openai', model: 'gpt-4.1',
      tokens_in: 100, tokens_out: 50, cost_usd: 0.001, version: 1,
    });
    expect(rec.input_tokens).toBeGreaterThan(0);
    // 'b/src/API.ts' is a blast caller file (src/api.ts): kept and rewritten to the blast spelling; ghost refs dropped
    expect(rec.risks).toHaveLength(1);
    expect(rec.risks[0]!.file_refs).toEqual([{ file: 'src/api.ts', start_line: 12 }]);
    expect(rec.review_focus).toEqual([{ file: 'src/a.ts', line: 2, reason: 'new code' }]);
    expect(rec.blast?.changed_symbols[0]?.name).toBe('doIt');
    expect(rec.missing.map((m) => m.item)).toContain('intent');
    // the stored row has the metadata
    const [row] = await pg.handle.db.select().from(t.prBrief).where(eq(t.prBrief.prId, prId));
    expect(row!.json).toMatchObject({ head_sha: 'head-1', model: 'gpt-4.1' });

    const got = await a.inject({ method: 'GET', url: `/pulls/${prId}/brief` });
    expect(got.json()).toEqual(rec);
    expect(calls()).toHaveLength(1);
    await a.close();
  });

  it('AC-23: the brief is stale after the PR head moved, and is not regenerated by GET', async () => {
    const { llm, calls } = makeLlm();
    const a = await app(llm);
    const prId = await makePr();
    await a.inject({ method: 'POST', url: `/pulls/${prId}/brief` });
    await pg.handle.db.update(t.pullRequests).set({ headSha: 'head-2' }).where(eq(t.pullRequests.id, prId));
    const got = await a.inject({ method: 'GET', url: `/pulls/${prId}/brief` });
    expect(got.json()).toMatchObject({ head_sha: 'head-1', stale: true });
    expect(calls()).toHaveLength(1);
    await a.close();
  });

  it('AC-40: a PR of another workspace and an unknown PR are 404 for GET and POST, with zero calls', async () => {
    const { llm, calls } = makeLlm();
    const prId = await makePr();
    const other = await app(llm, { auth: new FixedAuthProvider(userB, { id: wsB, name: 'Other' }) });
    for (const method of ['GET', 'POST'] as const) {
      expect((await other.inject({ method, url: `/pulls/${prId}/brief` })).statusCode).toBe(404);
    }
    await other.close();
    const a = await app(llm);
    for (const method of ['GET', 'POST'] as const) {
      expect((await a.inject({ method, url: `/pulls/${NO_PR}/brief` })).statusCode).toBe(404);
    }
    expect((await a.inject({ method: 'GET', url: '/pulls/not-a-uuid/brief' })).statusCode).toBe(422);
    expect(calls()).toHaveLength(0);
    await a.close();
  });

  it('AC-40: a PR without changed files is 422 no_changed_files with zero calls; GitHub detail files rescue it', async () => {
    const { llm, calls } = makeLlm();
    const a = await app(llm);
    const empty = await makePr({ files: [] });
    const res = await a.inject({ method: 'POST', url: `/pulls/${empty}/brief` });
    expect(res.statusCode).toBe(422);
    expect(JSON.stringify(res.json())).toContain('no_changed_files');
    expect(calls()).toHaveLength(0);
    await a.close();

    const gh = await app(llm, { github: new MockGitHubClient() });
    const rescued = await makePr({ files: [] });
    const ok = await gh.inject({ method: 'POST', url: `/pulls/${rescued}/brief` });
    expect(ok.statusCode).toBe(200);
    expect(calls()).toHaveLength(1);
    await gh.close();
  });

  it('AC-41: a merged PR can be regenerated and the row is replaced', async () => {
    const { llm, calls } = makeLlm();
    const a = await app(llm);
    const prId = await makePr({ status: 'merged' });
    const first = (await a.inject({ method: 'POST', url: `/pulls/${prId}/brief` })).json();
    const second = await a.inject({ method: 'POST', url: `/pulls/${prId}/brief` });
    expect(second.statusCode).toBe(200);
    expect(calls()).toHaveLength(2);
    expect(second.json().generated_at >= first.generated_at).toBe(true);
    const rows = await pg.handle.db.select().from(t.prBrief).where(eq(t.prBrief.prId, prId));
    expect(rows).toHaveLength(1);
    await a.close();
  });

  it('AC-19: a failed regenerate is a 502 with a reason and the previous brief stays', async () => {
    const { llm, state, calls } = makeLlm();
    const a = await app(llm);
    const prId = await makePr();
    const first = (await a.inject({ method: 'POST', url: `/pulls/${prId}/brief` })).json();
    state.fail = true;
    const bad = await a.inject({ method: 'POST', url: `/pulls/${prId}/brief` });
    expect(bad.statusCode).toBe(502);
    expect(JSON.stringify(bad.json())).toContain('llm_error');
    expect(calls()).toHaveLength(2);
    const got = await a.inject({ method: 'GET', url: `/pulls/${prId}/brief` });
    expect(got.json()).toEqual(first);
    await a.close();
  });

  it('AC-26: specs come from the agents that reviewed the PR, else from enabled agents', async () => {
    const db = pg.handle.db;
    const mkAgent = async (name: string, enabled: boolean, doc: string) => {
      const [ag] = await db
        .insert(t.agents)
        .values({ workspaceId: wsA, name, provider: 'openai', model: 'gpt-4.1', systemPrompt: 'p', enabled, contextDocs: [doc] })
        .returning();
      return ag!.id;
    };
    const reviewed = await mkAgent('brief-reviewed', false, 'docs/reviewed.md');
    const enabled = await mkAgent('brief-enabled', true, 'docs/enabled.md');
    const git = new MockGitClient({ diff: DIFF, files: { 'docs/reviewed.md': 'REVIEWED-SPEC', 'docs/enabled.md': 'ENABLED-SPEC' } });
    const { llm, calls } = makeLlm();
    const a = await app(llm, { git });

    const withRun = await makePr();
    await db.insert(t.agentRuns).values({ workspaceId: wsA, agentId: reviewed, prId: withRun, status: 'done' });
    const r1 = await a.inject({ method: 'POST', url: `/pulls/${withRun}/brief` });
    expect(r1.statusCode).toBe(200);
    const user1 = (calls()[0]!.req as { messages: { content: string }[] }).messages[1]!.content;
    expect(user1).toContain('REVIEWED-SPEC');
    expect(user1).not.toContain('ENABLED-SPEC');
    expect(r1.json().missing.map((m: { item: string }) => m.item)).not.toContain('specs');

    const noRun = await makePr();
    await a.inject({ method: 'POST', url: `/pulls/${noRun}/brief` });
    const user2 = (calls()[1]!.req as { messages: { content: string }[] }).messages[1]!.content;
    expect(user2).toContain('ENABLED-SPEC');
    expect(user2).not.toContain('REVIEWED-SPEC');

    await db.delete(t.agents).where(eq(t.agents.id, reviewed));
    await db.delete(t.agents).where(eq(t.agents.id, enabled));
    await a.close();
  });
});
