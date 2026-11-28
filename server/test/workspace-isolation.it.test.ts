import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { AuthProvider, AuthUser, AuthWorkspace } from '@devdigest/shared';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockEmbedder, MockGitClient } from '../src/adapters/mocks.js';
import * as t from '../src/db/schema.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

/** AuthProvider pinned to one workspace — simulates a caller of workspace B. */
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

/**
 * Tenancy: every id-addressed route must 404 for a resource owned by another
 * workspace. Workspace A is the seeded default (owner); workspace B is a
 * second tenant that knows A's ids and tries to read or mutate them.
 */
d('workspace isolation (Testcontainers pg)', () => {
  let pg: PgFixture;
  let db: PgFixture['handle']['db'];
  let appA: FastifyInstance;
  let appB: FastifyInstance;
  let wsA: string;
  let wsB: string;
  let repoId: string;
  let runId: string;
  let doneRunId: string;
  let reviewId: string;
  let findingId: string;

  beforeAll(async () => {
    pg = await startPg();
    db = pg.handle.db;
    await seed(db);
    const [a] = await db.select().from(t.workspaces);
    wsA = a!.id;
    const [b] = await db.insert(t.workspaces).values({ name: 'Other workspace' }).returning();
    wsB = b!.id;
    const [userB] = await db
      .insert(t.users)
      .values({ email: 'intruder@example.test', name: 'Intruder' })
      .returning();

    const overrides = { embedder: new MockEmbedder(), git: new MockGitClient({ diff: '' }) };
    // Build the apps BEFORE inserting runs: boot reaps 'running' rows.
    appA = await buildApp({ config: config(), db, overrides });
    appB = await buildApp({
      config: config(),
      db,
      overrides: {
        ...overrides,
        auth: new FixedAuthProvider(
          { id: userB!.id, email: userB!.email, name: userB!.name },
          { id: wsB, name: b!.name },
        ),
      },
    });

    const [repo] = await db
      .insert(t.repos)
      .values({ workspaceId: wsA, owner: 'acme', name: 'tenant-a', fullName: 'acme/tenant-a' })
      .returning();
    repoId = repo!.id;
    const [pr] = await db
      .insert(t.pullRequests)
      .values({
        workspaceId: wsA,
        repoId,
        number: 7,
        title: 'Tenant A PR',
        author: 'a',
        branch: 'feat/a',
        base: 'main',
        headSha: 'deadbeef',
        additions: 1,
        deletions: 0,
        filesCount: 1,
        status: 'needs_review',
      })
      .returning();
    const [run] = await db
      .insert(t.agentRuns)
      .values({ workspaceId: wsA, prId: pr!.id, status: 'running', source: 'local' })
      .returning();
    runId = run!.id;
    const [doneRun] = await db
      .insert(t.agentRuns)
      .values({ workspaceId: wsA, prId: pr!.id, status: 'done', source: 'local' })
      .returning();
    doneRunId = doneRun!.id;
    await db.insert(t.runTraces).values({ runId: doneRunId, trace: { secret: 'tenant-a' } });
    const [review] = await db
      .insert(t.reviews)
      .values({ workspaceId: wsA, prId: pr!.id, runId: doneRunId, kind: 'review', verdict: 'comment' })
      .returning();
    reviewId = review!.id;
    const [finding] = await db
      .insert(t.findings)
      .values({
        reviewId,
        file: 'src/a.ts',
        startLine: 1,
        endLine: 1,
        severity: 'WARNING',
        category: 'bug',
        title: 'Tenant A finding',
        rationale: 'private',
        confidence: 0.9,
      })
      .returning();
    findingId = finding!.id;
  });

  afterAll(async () => {
    await appA?.close();
    await appB?.close();
    await pg?.stop();
  });

  it('index-state: foreign repo → 404, own repo → 200', async () => {
    const foreign = await appB.inject({ method: 'GET', url: `/repos/${repoId}/index-state` });
    expect(foreign.statusCode).toBe(404);
    const own = await appA.inject({ method: 'GET', url: `/repos/${repoId}/index-state` });
    expect(own.statusCode).toBe(200);
    expect(own.json().repoId).toBe(repoId);
  });

  it('resync: foreign repo → 404 and no job is enqueued', async () => {
    const res = await appB.inject({ method: 'POST', url: `/repos/${repoId}/resync` });
    expect(res.statusCode).toBe(404);
    const jobs = await db.select().from(t.jobs).where(eq(t.jobs.workspaceId, wsB));
    expect(jobs).toHaveLength(0);
  });

  it('cancel: foreign run → 404 and the run keeps running', async () => {
    const res = await appB.inject({ method: 'POST', url: `/runs/${runId}/cancel` });
    expect(res.statusCode).toBe(404);
    const [row] = await db.select().from(t.agentRuns).where(eq(t.agentRuns.id, runId));
    expect(row!.status).toBe('running');
  });

  it('SSE events: foreign run → 404', async () => {
    const res = await appB.inject({ method: 'GET', url: `/runs/${runId}/events` });
    expect(res.statusCode).toBe(404);
  });

  it('trace: foreign run → 404, own run → 200', async () => {
    const foreign = await appB.inject({ method: 'GET', url: `/runs/${doneRunId}/trace` });
    expect(foreign.statusCode).toBe(404);
    const own = await appA.inject({ method: 'GET', url: `/runs/${doneRunId}/trace` });
    expect(own.statusCode).toBe(200);
    expect(own.json()).toEqual({ secret: 'tenant-a' });
  });

  it('finding actions: foreign finding → 404 and is not modified', async () => {
    for (const action of ['accept', 'dismiss']) {
      const res = await appB.inject({ method: 'POST', url: `/findings/${findingId}/${action}` });
      expect(res.statusCode).toBe(404);
    }
    const [row] = await db.select().from(t.findings).where(eq(t.findings.id, findingId));
    expect(row!.acceptedAt).toBeNull();
    expect(row!.dismissedAt).toBeNull();
  });

  it('delete run: foreign delete is a no-op; owner delete removes run + review atomically', async () => {
    const foreign = await appB.inject({ method: 'DELETE', url: `/runs/${doneRunId}` });
    expect(foreign.json()).toEqual({ ok: false });
    expect(await db.select().from(t.reviews).where(eq(t.reviews.id, reviewId))).toHaveLength(1);

    const own = await appA.inject({ method: 'DELETE', url: `/runs/${doneRunId}` });
    expect(own.json()).toEqual({ ok: true });
    expect(await db.select().from(t.reviews).where(eq(t.reviews.id, reviewId))).toHaveLength(0);
    expect(await db.select().from(t.agentRuns).where(eq(t.agentRuns.id, doneRunId))).toHaveLength(0);
    expect(await db.select().from(t.findings).where(eq(t.findings.id, findingId))).toHaveLength(0);
  });

  it('owner can still cancel its own run', async () => {
    const res = await appA.inject({ method: 'POST', url: `/runs/${runId}/cancel` });
    expect(res.statusCode).toBe(200);
    const [row] = await db.select().from(t.agentRuns).where(eq(t.agentRuns.id, runId));
    expect(row!.status).toBe('cancelled');
  });
});
