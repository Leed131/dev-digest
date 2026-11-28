import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockLLMProvider, MockEmbedder, MockGitClient } from '../src/adapters/mocks.js';
import type { RepoIntel } from '../src/modules/repo-intel/types.js';
import * as t from '../src/db/schema.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

const FILES: Record<string, string> = {
  'package.json': '{ "name": "quick-blog" }',
  'src/context/AppContext.jsx': [
    "import toast from 'react-hot-toast'",
    'try {',
    '  await load()',
    '} catch (error) {',
    '  toast.error(error.message || MESSAGES.ERROR_FETCH_BLOGS)',
    '}',
  ].join('\n'),
  'src/api/index.js': "export { default as axios } from './axiosConfig'",
};

const EXTRACTION = {
  conventions: [
    {
      rule: 'Errors from API calls are shown via toast with MESSAGES fallbacks',
      category: 'Error handling',
      evidence_path: 'src/context/AppContext.jsx',
      evidence_snippet: 'toast.error(error.message || MESSAGES.ERROR_FETCH_BLOGS)',
      confidence: 0.6,
    },
    {
      rule: 'HTTP goes through the shared axios instance',
      category: 'api layer',
      evidence_path: 'src/api/index.js',
      evidence_snippet: "export { default as axios } from './axiosConfig'",
      confidence: 0.5,
    },
    // invented code → dropped by the evidence check
    {
      rule: 'Use fetch with then-chains',
      category: 'api layer',
      evidence_path: 'src/api/index.js',
      evidence_snippet: 'fetch(url).then((r) => r.json())',
      confidence: 0.9,
    },
    // a path the model was never given → dropped
    {
      rule: 'Secrets live in .env',
      category: 'config',
      evidence_path: '.env',
      evidence_snippet: 'API_KEY=',
      confidence: 0.9,
    },
  ],
};

d('Conventions extractor (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let repoId: string;
  let llm: MockLLMProvider;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'burnjohn', name: 'quick-blog', fullName: 'burnjohn/quick-blog' })
      .returning();
    repoId = repo!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  function app(samples = ['src/context/AppContext.jsx', 'src/api/index.js']) {
    llm = new MockLLMProvider('openai', { structuredBySchema: { ConventionExtraction: EXTRACTION } });
    const repoIntel = { getConventionSamples: async () => samples } as unknown as RepoIntel;
    return buildApp({
      config: config(),
      db: pg.handle.db,
      overrides: {
        embedder: new MockEmbedder(),
        git: new MockGitClient({ files: FILES }),
        llm: { openai: llm, openrouter: llm, anthropic: llm },
        repoIntel,
      },
    });
  }

  it('empty state before the first scan', async () => {
    const a = await app();
    const res = await a.inject({ method: 'GET', url: `/repos/${repoId}/conventions` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ conventions: [], last_scan_at: null });
    await a.close();
  });

  it('extract: one model call, configs + samples sent, ungrounded candidates dropped', async () => {
    const a = await app();
    const res = await a.inject({ method: 'POST', url: `/repos/${repoId}/conventions/extract` });
    expect(res.statusCode).toBe(200);
    const state = res.json();
    expect(state.conventions.map((c: { rule: string }) => c.rule).sort()).toEqual([
      'Errors from API calls are shown via toast with MESSAGES fallbacks',
      'HTTP goes through the shared axios instance',
    ]);
    const toast = state.conventions.find((c: { category: string }) => c.category === 'error handling');
    expect(toast).toMatchObject({ evidence_line: 5, status: 'pending', accepted: false });
    expect(toast.evidence_snippet).toBe('  toast.error(error.message || MESSAGES.ERROR_FETCH_BLOGS)');
    expect(state.last_scan_at).not.toBeNull();

    const calls = llm.calls.filter((c) => c.method === 'completeStructured');
    expect(calls).toHaveLength(1);
    const prompt = (calls[0]!.req as { messages: { content: string }[] }).messages[1]!.content;
    expect(prompt).toContain('<untrusted path="package.json">');
    expect(prompt).toContain('<untrusted path="src/api/index.js">');
    expect(prompt).not.toContain('tsconfig.json'); // missing config files are skipped
    await a.close();
  });

  it('accept / reject / edit, and re-scan keeps accepted without duplicates', async () => {
    const a = await app();
    const { conventions } = (await a.inject({ method: 'GET', url: `/repos/${repoId}/conventions` })).json();
    const [first, second] = conventions;
    const acc = await a.inject({ method: 'PATCH', url: `/conventions/${first.id}`, payload: { status: 'accepted' } });
    expect(acc.json()).toMatchObject({ status: 'accepted', accepted: true });
    const edited = await a.inject({ method: 'PATCH', url: `/conventions/${first.id}`, payload: { rule: '  Edited rule  ' } });
    expect(edited.json().rule).toBe('Edited rule');
    await a.inject({ method: 'PATCH', url: `/conventions/${second.id}`, payload: { status: 'rejected' } });

    const after = (await a.inject({ method: 'POST', url: `/repos/${repoId}/conventions/extract` })).json();
    const rules = after.conventions.map((c: { rule: string }) => c.rule);
    // the accepted (edited) one stays; the rejected one comes back as pending
    expect(after.conventions.find((c: { id: string }) => c.id === first.id).status).toBe('accepted');
    expect(rules.filter((r: string) => r === second.rule)).toHaveLength(1);
    expect(after.conventions).toHaveLength(3); // accepted + 2 fresh pending (first's original text is new again)

    // re-scan never duplicates a rule whose text equals an accepted one
    await a.inject({ method: 'PATCH', url: `/conventions/${first.id}`, payload: { rule: EXTRACTION.conventions[0]!.rule } });
    const again = (await a.inject({ method: 'POST', url: `/repos/${repoId}/conventions/extract` })).json();
    expect(again.conventions).toHaveLength(2);
    expect(again.conventions.filter((c: { status: string }) => c.status === 'accepted')).toHaveLength(1);
    await a.close();
  });

  it('PATCH validates the body and is workspace-scoped', async () => {
    const a = await app();
    const { conventions } = (await a.inject({ method: 'GET', url: `/repos/${repoId}/conventions` })).json();
    expect((await a.inject({ method: 'PATCH', url: `/conventions/${conventions[0].id}`, payload: {} })).statusCode).toBe(422);
    const [other] = await pg.handle.db.insert(t.workspaces).values({ name: 'other' }).returning();
    await pg.handle.db
      .update(t.conventions)
      .set({ workspaceId: other!.id })
      .where(and(eq(t.conventions.id, conventions[0].id)));
    const res = await a.inject({ method: 'PATCH', url: `/conventions/${conventions[0].id}`, payload: { status: 'accepted' } });
    expect(res.statusCode).toBe(404);
    await a.close();
  });

  it('a repo with no indexed samples gets a clear 422, not a model call', async () => {
    const a = await app([]);
    const [empty] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name: 'empty', fullName: 'acme/empty' })
      .returning();
    const res = await a.inject({ method: 'POST', url: `/repos/${empty!.id}/conventions/extract` });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.message).toMatch(/indexed/);
    expect(llm.calls.filter((c) => c.method === 'completeStructured')).toHaveLength(0);
    await a.close();
  });

  it('an extracted skill keeps enabled=false and its evidence files', async () => {
    const a = await app();
    const res = await a.inject({
      method: 'POST',
      url: '/skills',
      payload: {
        name: 'repo-conventions',
        description: '2 house conventions extracted from burnjohn/quick-blog',
        type: 'convention',
        source: 'extracted',
        enabled: false,
        body: '# repo-conventions\n## api layer\nUse axios.',
        evidence_files: ['src/api/index.js'],
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ source: 'extracted', type: 'convention', enabled: false, evidence_files: ['src/api/index.js'] });
    await a.close();
  });
});
