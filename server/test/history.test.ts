import { describe, it, expect } from 'vitest';
import type { CommitPull, RepoRef } from '@devdigest/shared';
import { MockGitHubClient } from '../src/adapters/mocks.js';
import { buildHistory, buildNotes, mapLimit } from '../src/modules/history/helpers.js';
import { HistoryService } from '../src/modules/history/service.js';
import type { Container } from '../src/platform/container.js';

const pr = (number: number, merged_at: string | null, title = `PR ${number}`): CommitPull => ({
  number,
  title,
  author: 'dev',
  merged_at,
});

describe('buildHistory', () => {
  it('drops the current PR and unmerged PRs, dedupes, sorts newest first and caps', () => {
    const out = buildHistory({
      currentNumber: 10,
      filesByCommit: new Map([
        ['s1', ['a.ts']],
        ['s2', ['b.ts']],
        ['s3', ['a.ts']],
        ['s4', ['c.ts']],
      ]),
      pullsByCommit: new Map([
        ['s1', [pr(10, '2026-05-01T00:00:00Z'), pr(3, '2026-03-01T00:00:00Z')]],
        ['s2', [pr(3, '2026-03-01T00:00:00Z'), pr(4, '2026-04-01T00:00:00Z')]],
        ['s3', [pr(5, null)]],
        ['s4', [pr(6, '2026-02-01T00:00:00Z')]],
      ]),
      cap: 2,
    });
    expect(out.history.map((h) => h.pr_number)).toEqual([4, 3]);
    expect(out.history[1]).toMatchObject({ files_overlap: ['a.ts', 'b.ts'], notes: 'Touched: a.ts, b.ts', author: 'dev' });
  });

  it('is empty without commits', () => {
    expect(buildHistory({ currentNumber: 1, filesByCommit: new Map(), pullsByCommit: new Map() })).toEqual({ history: [] });
  });
});

describe('buildNotes', () => {
  it('names up to three paths then counts the rest', () => {
    expect(buildNotes(['a', 'b', 'c', 'd', 'e'])).toBe('Touched: a, b, c, +2 more');
  });
});

describe('HistoryService (mocked GitHub client)', () => {
  const pull = { id: 'p1', repoId: 'r1', number: 10 };
  const repoRow = { id: 'r1', owner: 'acme', name: 'app' };

  function service(github: () => Promise<unknown>, paths: string[]) {
    const svc = new HistoryService({ db: {}, github } as unknown as Container);
    const repo = (svc as unknown as { repo: Record<string, unknown> }).repo;
    repo.getPull = async (ws: string, id: string) => (ws === 'ws' && id === 'p1' ? pull : undefined);
    repo.getRepo = async () => repoRow;
    repo.getFilePaths = async () => paths;
    return svc;
  }
  const log = { warn: () => undefined };

  it('maps commits on the changed files to prior merged PRs', async () => {
    const calls: RepoRef[] = [];
    const gh = new MockGitHubClient({
      commitsByPath: { 'a.ts': ['s1'], 'b.ts': ['s1', 's2'] },
      pullsByCommit: {
        s1: [pr(7, '2026-03-18T00:00:00Z', 'Introduce api')],
        s2: [pr(10, '2026-05-01T00:00:00Z')],
      },
    });
    const orig = gh.listPullsForCommit.bind(gh);
    gh.listPullsForCommit = async (r, sha) => (calls.push(r), orig(r, sha));
    const out = await service(async () => gh, ['a.ts', 'b.ts']).get('ws', 'p1', log);
    expect(out.history).toHaveLength(1);
    expect(out.history[0]).toMatchObject({ pr_number: 7, title: 'Introduce api', files_overlap: ['a.ts', 'b.ts'] });
    expect(calls[0]).toEqual({ owner: 'acme', name: 'app' });
  });

  it('returns an empty history when GitHub is unavailable or fails', async () => {
    const noToken = service(async () => {
      throw new Error('GITHUB_TOKEN is not configured');
    }, ['a.ts']);
    expect(await noToken.get('ws', 'p1', log)).toEqual({ history: [] });

    const gh = new MockGitHubClient();
    gh.listCommitShasForPath = async () => {
      throw new Error('boom');
    };
    expect(await service(async () => gh, ['a.ts']).get('ws', 'p1', log)).toEqual({ history: [] });
  });

  it('throws NotFound for a PR outside the workspace', async () => {
    await expect(service(async () => new MockGitHubClient(), []).get('other', 'p1', log)).rejects.toThrow('not found');
  });
});

describe('mapLimit', () => {
  it('keeps order, caps concurrency and turns a failed call into []', async () => {
    let inFlight = 0;
    let peak = 0;
    const out = await mapLimit([1, 2, 3, 4, 5], 2, async (n) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
      if (n === 3) throw new Error('boom');
      return [n * 10];
    });
    expect(out).toEqual([[10], [20], [], [40], [50]]);
    expect(peak).toBe(2);
  });
});
