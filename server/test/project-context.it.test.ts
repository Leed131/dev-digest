import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { AuthProvider } from '@devdigest/shared';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockEmbedder, MockGitClient } from '../src/adapters/mocks.js';
import * as t from '../src/db/schema.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

const FILES = {
  'specs/a.md': '# Spec A\nbody',
  'docs/arch/b.md': '# Arch\napi must not import db',
  'insights/c.md': '# Insight',
  'src/readme.md': 'not in the glob',
  'docs/not-md.txt': 'x',
};

d('project-context routes (Testcontainers pg)', () => {
  let pg: PgFixture;
  let appA: FastifyInstance;
  let appB: FastifyInstance;
  let repoId: string;
  let agentId: string;
  let skillId: string;

  beforeAll(async () => {
    pg = await startPg();
    const db = pg.handle.db;
    await seed(db);
    const [a] = await db.select().from(t.workspaces);
    const [b] = await db.insert(t.workspaces).values({ name: 'Other' }).returning();
    const [userB] = await db.insert(t.users).values({ email: 'x@example.test', name: 'X' }).returning();
    const overrides = { embedder: new MockEmbedder(), git: new MockGitClient({ files: FILES }) };
    appA = await buildApp({ config: config(), db, overrides });
    const authB: AuthProvider = {
      currentUser: async () => ({ id: userB!.id, email: userB!.email, name: userB!.name }),
      currentWorkspace: async () => ({ id: b!.id, name: b!.name }),
    } as AuthProvider;
    appB = await buildApp({ config: config(), db, overrides: { ...overrides, auth: authB } });

    const [repo] = await db
      .insert(t.repos)
      .values({ workspaceId: a!.id, owner: 'acme', name: 'ctx', fullName: 'acme/ctx' })
      .returning();
    repoId = repo!.id;
    const agents = (await appA.inject({ method: 'GET', url: '/agents' })).json();
    agentId = agents[0].id;
    const [skill] = await db
      .insert(t.skills)
      .values({ workspaceId: a!.id, name: 'Sk', description: '', type: 'custom', source: 'manual', body: 'b' })
      .returning();
    skillId = skill!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  it('lists only glob-matching .md docs with type, folder, tokens and used_by (AC-1, AC-3)', async () => {
    const res = await appA.inject({ method: 'GET', url: `/repos/${repoId}/context-docs` });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.available).toBe(true);
    expect(body.docs.map((x: { path: string }) => x.path)).toEqual(['docs/arch/b.md', 'insights/c.md', 'specs/a.md']);
    expect(body.docs[0]).toMatchObject({ name: 'b.md', folder: 'docs/arch', type: 'docs', used_by: 0 });
    expect(body.docs[0].tokens).toBeGreaterThan(0);
  });

  it('serves a preview, 404 outside the glob set or tree (AC-5)', async () => {
    const ok = await appA.inject({ method: 'GET', url: `/repos/${repoId}/context-docs/content?path=specs/a.md` });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ path: 'specs/a.md', type: 'specs', content: FILES['specs/a.md'] });
    for (const p of ['src/readme.md', 'specs/missing.md', '../etc/passwd.md']) {
      const r = await appA.inject({ method: 'GET', url: `/repos/${repoId}/context-docs/content?path=${p}` });
      expect(r.statusCode, p).toBe(404);
    }
  });

  it('stores ordered agent paths, reports inherited skill docs and used_by (AC-6, AC-7, AC-22, AC-23)', async () => {
    const put = await appA.inject({
      method: 'PUT',
      url: `/agents/${agentId}/context-docs`,
      payload: { paths: ['specs/a.md', 'docs/arch/b.md', 'specs/a.md'] },
    });
    expect(put.statusCode).toBe(200);
    expect(put.json().paths).toEqual(['specs/a.md', 'docs/arch/b.md']);
    expect((await appA.inject({ method: 'GET', url: `/agents/${agentId}/context-docs` })).json().paths).toEqual([
      'specs/a.md',
      'docs/arch/b.md',
    ]);

    // skill docs, then link the skill to the agent
    const sp = await appA.inject({ method: 'PUT', url: `/skills/${skillId}/context-docs`, payload: { paths: ['insights/c.md', 'specs/a.md'] } });
    expect(sp.json().paths).toEqual(['insights/c.md', 'specs/a.md']);
    await appA.inject({ method: 'POST', url: `/agents/${agentId}/skills`, payload: { links: [{ skill_id: skillId, enabled: true }] } });
    const got = (await appA.inject({ method: 'GET', url: `/agents/${agentId}/context-docs` })).json();
    expect(got.inherited).toEqual([{ path: 'insights/c.md', skill_id: skillId, skill_name: 'Sk' }]);

    const list = (await appA.inject({ method: 'GET', url: `/repos/${repoId}/context-docs` })).json();
    const used = Object.fromEntries(list.docs.map((x: { path: string; used_by: number }) => [x.path, x.used_by]));
    expect(used).toEqual({ 'docs/arch/b.md': 1, 'insights/c.md': 1, 'specs/a.md': 1 });
  });

  it('rejects bad bodies with 422 (AC-6, AC-8)', async () => {
    for (const paths of [['../x.md'], ['a.txt'], ['/abs.md'], Array.from({ length: 51 }, (_, i) => `docs/${i}.md`)]) {
      const r = await appA.inject({ method: 'PUT', url: `/agents/${agentId}/context-docs`, payload: { paths } });
      expect(r.statusCode).toBe(422);
    }
    expect((await appA.inject({ method: 'PUT', url: `/skills/${skillId}/context-docs`, payload: {} })).statusCode).toBe(422);
  });

  it('returns 404 for another workspace\'s ids (AC-6, AC-8)', async () => {
    const calls = [
      appB.inject({ method: 'GET', url: `/repos/${repoId}/context-docs` }),
      appB.inject({ method: 'GET', url: `/repos/${repoId}/context-docs/content?path=specs/a.md` }),
      appB.inject({ method: 'GET', url: `/agents/${agentId}/context-docs` }),
      appB.inject({ method: 'PUT', url: `/agents/${agentId}/context-docs`, payload: { paths: [] } }),
      appB.inject({ method: 'GET', url: `/skills/${skillId}/context-docs` }),
      appB.inject({ method: 'PUT', url: `/skills/${skillId}/context-docs`, payload: { paths: [] } }),
    ];
    for (const r of await Promise.all(calls)) expect(r.statusCode).toBe(404);
  });
});
