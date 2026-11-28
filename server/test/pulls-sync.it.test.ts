/**
 * Phase 2 layering guarantees (Testcontainers pg):
 *  - GET /pulls/:id replaces files + commits + the PR row atomically: a failing
 *    insert leaves the previously persisted detail in place (and it is served).
 *  - POST /repos/:id/poll and GET /repos/:id/pulls share one upsert, so both
 *    write the same row (incl. opened_at, which the old poll copy dropped).
 *  - persistReviewOutcome is all-or-nothing.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockGitHubClient } from '../src/adapters/mocks.js';
import * as t from '../src/db/schema.js';
import type { Finding, PrMeta } from '@devdigest/shared';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

let seq = 0;
async function insertRepo(db: PgFixture['handle']['db'], workspaceId: string) {
  const name = `sync-${seq++}`;
  const [repo] = await db
    .insert(t.repos)
    .values({ workspaceId, owner: 'acme', name, fullName: `acme/${name}` })
    .returning();
  return repo!;
}

const GH_PR: PrMeta = {
  number: 31,
  title: 'Cache the config',
  author: 'marisa.koch',
  branch: 'feat/cache',
  base: 'main',
  head_sha: 'cafe1234',
  additions: 5,
  deletions: 2,
  files_count: 1,
  status: 'open',
  opened_at: '2026-06-01T00:00:00Z',
  updated_at: '2026-06-01T03:00:00Z',
};

d('pulls sync + atomic writes (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  it('a failing PR-detail refresh rolls back and serves the old files/commits', async () => {
    const db = pg.handle.db;
    const repo = await insertRepo(db, workspaceId);

    // 1) Import + a good detail refresh persists files/commits.
    const good = await buildApp({ config: config(), db, overrides: { github: new MockGitHubClient({ pulls: [GH_PR] }) } });
    await good.inject({ method: 'GET', url: `/repos/${repo.id}/pulls` });
    const [pr] = await db.select().from(t.pullRequests).where(eq(t.pullRequests.repoId, repo.id));
    const first = await good.inject({ method: 'GET', url: `/pulls/${pr!.id}` });
    expect(first.statusCode).toBe(200);
    expect(first.json().files.map((f: { path: string }) => f.path)).toEqual(['src/config.ts']);
    await good.close();

    // 2) A detail whose files are fine but whose commit violates NOT NULL:
    //    files are deleted+inserted BEFORE the commit insert fails.
    const bad = new MockGitHubClient({
      pulls: [GH_PR],
      detail: {
        body: 'new body',
        additions: 999,
        files: [{ path: 'src/new.ts', additions: 1, deletions: 0, patch: null }],
        commits: [{ sha: null as unknown as string, message: 'x', author: 'y', committed_at: null }],
      },
    });
    const app = await buildApp({ config: config(), db, overrides: { github: bad } });
    const res = await app.inject({ method: 'GET', url: `/pulls/${pr!.id}` });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    // Degraded path serves the persisted detail — the OLD one, untouched.
    expect(body.files.map((f: { path: string }) => f.path)).toEqual(['src/config.ts']);
    expect(body.commits.map((c: { sha: string }) => c.sha)).toEqual(['a1b2c3d4']);
    expect(body.body).toBe('Add rate limiting. Closes #471.');

    const files = await db.select().from(t.prFiles).where(eq(t.prFiles.prId, pr!.id));
    expect(files.map((f) => f.path)).toEqual(['src/config.ts']);
    const [row] = await db.select().from(t.pullRequests).where(eq(t.pullRequests.id, pr!.id));
    expect(row!.additions).not.toBe(999);
    await app.close();
  });

  it('poll and the PR list write the same row (opened_at included)', async () => {
    const db = pg.handle.db;
    const polledRepo = await insertRepo(db, workspaceId);
    const listedRepo = await insertRepo(db, workspaceId);
    const app = await buildApp({ config: config(), db, overrides: { github: new MockGitHubClient({ pulls: [GH_PR] }) } });

    const poll = await app.inject({ method: 'POST', url: `/repos/${polledRepo.id}/poll` });
    expect(poll.statusCode).toBe(200);
    expect(poll.json()).toEqual({ synced: 1, reviewTriggered: false });
    await app.inject({ method: 'GET', url: `/repos/${listedRepo.id}/pulls` });

    const pick = async (repoId: string) => {
      const [r] = await db.select().from(t.pullRequests).where(eq(t.pullRequests.repoId, repoId));
      return {
        number: r!.number,
        title: r!.title,
        headSha: r!.headSha,
        status: r!.status,
        openedAt: r!.openedAt?.toISOString(),
        updatedAt: r!.updatedAt?.toISOString(),
      };
    };
    const polled = await pick(polledRepo.id);
    expect(polled.openedAt).toBe('2026-06-01T00:00:00.000Z');
    expect(polled).toEqual(await pick(listedRepo.id));

    const [repoRow] = await db.select().from(t.repos).where(eq(t.repos.id, polledRepo.id));
    expect(repoRow!.lastPolledAt).not.toBeNull();
    await app.close();
  });

  it('persistReviewOutcome is all-or-nothing', async () => {
    const db = pg.handle.db;
    const repo = await insertRepo(db, workspaceId);
    const app = await buildApp({ config: config(), db, overrides: { github: new MockGitHubClient({ pulls: [GH_PR] }) } });
    await app.inject({ method: 'GET', url: `/repos/${repo.id}/pulls` });
    const [pr] = await db.select().from(t.pullRequests).where(eq(t.pullRequests.repoId, repo.id));
    const reviewRepo = app.container.reviewRepo;
    const runId = await reviewRepo.createAgentRun({ workspaceId, agentId: null, prId: pr!.id, provider: null, model: 'm' });

    const finding = {
      file: 'a.ts', start_line: 1, end_line: 1, severity: 'high', category: 'bug',
      title: null, rationale: 'r', confidence: 0.9,
    } as unknown as Finding;
    const input = {
      review: {
        workspaceId, prId: pr!.id, agentId: null, runId, kind: 'review' as const,
        verdict: 'comment', summary: 's', score: 50, model: 'm',
      },
      findings: [finding],
      headSha: 'cafe1234',
      run: { runId, durationMs: 1, tokensIn: 1, tokensOut: 1, grounding: '1/1 passed', score: 50, blockers: 1, error: null, costUsd: 0.01 },
    };
    await expect(reviewRepo.persistReviewOutcome(input)).rejects.toThrow();

    expect(await db.select().from(t.reviews).where(eq(t.reviews.runId, runId))).toHaveLength(0);
    const [run] = await db.select().from(t.agentRuns).where(eq(t.agentRuns.id, runId));
    expect(run!.status).toBe('running');
    const [prRow] = await db.select().from(t.pullRequests).where(eq(t.pullRequests.id, pr!.id));
    expect(prRow!.lastReviewedSha).toBeNull();

    // The valid outcome lands as a whole.
    const ok = await reviewRepo.persistReviewOutcome({
      ...input,
      findings: [{ ...finding, title: 'Bug' } as Finding],
    });
    expect(ok.findings).toHaveLength(1);
    const [done] = await db.select().from(t.agentRuns).where(eq(t.agentRuns.id, runId));
    expect(done).toMatchObject({ status: 'done', findingsCount: 1, blockers: 1 });
    const [reviewed] = await db.select().from(t.pullRequests).where(eq(t.pullRequests.id, pr!.id));
    expect(reviewed!.lastReviewedSha).toBe('cafe1234');
    await app.close();
  });
});
