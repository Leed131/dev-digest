import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { AuthProvider, AuthUser, AuthWorkspace } from '@devdigest/shared';
import { BlastRadiusResponse } from '@devdigest/shared';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockEmbedder, MockGitClient, MockGitHubClient } from '../src/adapters/mocks.js';
import * as t from '../src/db/schema.js';
import type { BlastResult, RepoIntel } from '../src/modules/repo-intel/types.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

const DIFF =
  'diff --git a/src/lib.ts b/src/lib.ts\n--- a/src/lib.ts\n+++ b/src/lib.ts\n@@ -1,2 +1,3 @@\n a\n+b\n c';

class FixedAuthProvider implements AuthProvider {
  constructor(
    private user: AuthUser,
    private workspace: AuthWorkspace,
  ) {}
  async currentUser(): Promise<AuthUser> {
    return this.user;
  }
  async currentWorkspace(): Promise<AuthWorkspace> {
    return this.workspace;
  }
}

/** Fake facade: only getBlastRadius is used by the blast module. */
function fakeIntel(impl: (repoId: string, files: string[]) => Promise<BlastResult>) {
  const calls: { repoId: string; files: string[] }[] = [];
  const intel = {
    getBlastRadius: async (repoId: string, files: string[]) => {
      calls.push({ repoId, files });
      return impl(repoId, files);
    },
  } as unknown as RepoIntel;
  return { intel, calls };
}

d('GET /pulls/:id/blast (Testcontainers pg)', () => {
  let pg: PgFixture;
  let prId: string;
  let repoId: string;
  let wsB: string;
  let userB: { id: string; email: string; name: string };

  beforeAll(async () => {
    pg = await startPg();
    const db = pg.handle.db;
    await seed(db);
    const [ws] = await db.select().from(t.workspaces);
    const [b] = await db.insert(t.workspaces).values({ name: 'Other workspace' }).returning();
    wsB = b!.id;
    const [u] = await db.insert(t.users).values({ email: 'blast-b@example.test', name: 'B' }).returning();
    userB = { id: u!.id, email: u!.email, name: u!.name };
    const [repo] = await db
      .insert(t.repos)
      .values({ workspaceId: ws!.id, owner: 'acme', name: 'blast', fullName: 'acme/blast' })
      .returning();
    repoId = repo!.id;
    const [pr] = await db
      .insert(t.pullRequests)
      .values({
        workspaceId: ws!.id,
        repoId,
        number: 3,
        title: 'Blast PR',
        author: 'a',
        branch: 'feat/x',
        base: 'main',
        headSha: 'cafebabe',
        additions: 1,
        deletions: 0,
        filesCount: 1,
        status: 'needs_review',
      })
      .returning();
    prId = pr!.id;
  }, 120_000);

  afterAll(async () => {
    await pg?.stop();
  });

  const build = (intel: RepoIntel, extra: Record<string, unknown> = {}) =>
    buildApp({
      config: config(),
      db: pg.handle.db,
      overrides: { embedder: new MockEmbedder(), git: new MockGitClient({ diff: DIFF }), repoIntel: intel, ...extra },
    });

  it('404s for an unknown PR', async () => {
    const { intel, calls } = fakeIntel(async () => {
      throw new Error('must not be called');
    });
    const app: FastifyInstance = await build(intel);
    const res = await app.inject({ method: 'GET', url: '/pulls/00000000-0000-4000-8000-000000000000/blast' });
    expect(res.statusCode).toBe(404);
    expect(res.json().message ?? res.json().error?.message).toContain('Pull request not found');
    expect(calls).toHaveLength(0);
    await app.close();
  });

  it('404s for a PR of another workspace', async () => {
    const { intel, calls } = fakeIntel(async () => {
      throw new Error('must not be called');
    });
    const app = await build(intel, {
      auth: new FixedAuthProvider(userB, { id: wsB, name: 'Other workspace' }),
    });
    const res = await app.inject({ method: 'GET', url: `/pulls/${prId}/blast` });
    expect(res.statusCode).toBe(404);
    expect(calls).toHaveLength(0);
    await app.close();
  });

  it('returns the mapped shape and calls the facade exactly once', async () => {
    const { intel, calls } = fakeIntel(async () => ({
      changedSymbols: [{ file: 'src/lib.ts', name: 'doIt', kind: 'function' }],
      callers: [
        { file: 'src/lib.ts', symbol: 'self', viaSymbol: 'doIt', line: 1, rank: 1 },
        { file: 'src/api.ts', symbol: 'handler', viaSymbol: 'doIt', line: 12, rank: 0.7 },
      ],
      impactedEndpoints: ['GET /x'],
      factsByFile: { 'src/api.ts': { endpoints: ['GET /x'], crons: ['@daily'] } },
      degraded: false,
    }));
    const app = await build(intel);
    const res = await app.inject({ method: 'GET', url: `/pulls/${prId}/blast` });
    expect(res.statusCode).toBe(200);
    const body = BlastRadiusResponse.parse(res.json());
    expect(body.downstream).toEqual([
      {
        symbol: 'doIt',
        callers: [{ name: 'handler', file: 'src/api.ts', line: 12, endpoints: ['GET /x'], crons: ['@daily'] }],
        endpoints_affected: ['GET /x'],
        crons_affected: ['@daily'],
      },
    ]);
    expect(body.degraded).toBe(false);
    expect(body.limits?.max_callers_per_symbol).toBe(20);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({ repoId, files: ['src/lib.ts'] });
    await app.close();
  });

  it('answers 200 degraded/index_failed when the facade throws', async () => {
    const { intel } = fakeIntel(async () => {
      throw new Error('boom');
    });
    const app = await build(intel);
    const res = await app.inject({ method: 'GET', url: `/pulls/${prId}/blast` });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.degraded).toBe(true);
    expect(body.reason).toBe('index_failed');
    expect(body.downstream).toEqual([]);
    await app.close();
  });

  describe('GET /pulls/:id/history', () => {
    const noIntel = () => fakeIntel(async () => { throw new Error('unused'); }).intel;

    it('lists prior merged PRs for the changed files and drops the current PR', async () => {
      await pg.handle.db.insert(t.prFiles).values({ prId, path: 'src/lib.ts', additions: 1, deletions: 0 });
      const github = new MockGitHubClient({
        commitsByPath: { 'src/lib.ts': ['c1', 'c2'] },
        pullsByCommit: {
          c1: [{ number: 1, title: 'Original lib', author: 'dee', merged_at: '2026-03-18T00:00:00Z' }],
          c2: [{ number: 3, title: 'This PR', author: 'a', merged_at: '2026-04-01T00:00:00Z' }],
        },
      });
      const app = await build(noIntel(), { github });
      const res = await app.inject({ method: 'GET', url: `/pulls/${prId}/history` });
      expect(res.statusCode).toBe(200);
      expect(res.json().history).toEqual([
        {
          pr_number: 1,
          title: 'Original lib',
          merged_at: '2026-03-18T00:00:00Z',
          author: 'dee',
          files_overlap: ['src/lib.ts'],
          notes: 'Touched: src/lib.ts',
        },
      ]);
      await app.close();
    });

    it('answers 200 with an empty history when GitHub fails', async () => {
      const github = new MockGitHubClient();
      github.listCommitShasForPath = async () => {
        throw new Error('rate limited');
      };
      const app = await build(noIntel(), { github });
      const res = await app.inject({ method: 'GET', url: `/pulls/${prId}/history` });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ history: [] });
      await app.close();
    });

    it('404s for a PR of another workspace', async () => {
      const app = await build(noIntel(), {
        github: new MockGitHubClient(),
        auth: new FixedAuthProvider(userB, { id: wsB, name: 'Other workspace' }),
      });
      const res = await app.inject({ method: 'GET', url: `/pulls/${prId}/history` });
      expect(res.statusCode).toBe(404);
      await app.close();
    });
  });
});
