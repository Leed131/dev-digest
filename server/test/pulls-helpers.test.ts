import { describe, it, expect } from 'vitest';
import type { PrMeta } from '@devdigest/shared';
import {
  latestScoreByPr,
  needsDiffStats,
  toPersistedDetailDto,
  toPrListDto,
  toPullConflictUpdate,
  toPullInsert,
  toReviewCommentInput,
} from '../src/modules/pulls/helpers.js';
import type { PullRow } from '../src/db/rows.js';

const GH_PR: PrMeta = {
  number: 7,
  title: 'Add limiter',
  author: 'marisa',
  branch: 'feat/rl',
  base: 'main',
  head_sha: 'abc',
  additions: 0,
  deletions: 0,
  files_count: 0,
  status: 'open',
  opened_at: '2026-06-01T00:00:00Z',
  updated_at: '2026-06-02T00:00:00Z',
};

function row(over: Partial<PullRow> = {}): PullRow {
  return {
    id: 'pr-1',
    workspaceId: 'ws',
    repoId: 'repo',
    number: 7,
    title: 'Add limiter',
    author: 'marisa',
    branch: 'feat/rl',
    base: 'main',
    headSha: 'abc',
    additions: 3,
    deletions: 1,
    filesCount: 2,
    status: 'open',
    body: null,
    lastReviewedSha: null,
    openedAt: new Date('2026-06-01T00:00:00Z'),
    updatedAt: new Date('2026-06-02T00:00:00Z'),
    ...over,
  } as PullRow;
}

describe('pulls helpers', () => {
  it('toPullInsert maps the GitHub payload, including opened_at', () => {
    const v = toPullInsert('ws', 'repo', GH_PR);
    expect(v).toMatchObject({ workspaceId: 'ws', repoId: 'repo', number: 7, headSha: 'abc', filesCount: 0 });
    expect(v.openedAt).toEqual(new Date('2026-06-01T00:00:00Z'));
    expect(v.updatedAt).toEqual(new Date('2026-06-02T00:00:00Z'));
    expect(toPullInsert('ws', 'repo', { ...GH_PR, opened_at: null, updated_at: null })).toMatchObject({
      openedAt: null,
      updatedAt: null,
    });
  });

  it('toPullConflictUpdate refreshes only title/head/status/updated_at', () => {
    expect(Object.keys(toPullConflictUpdate(GH_PR)).sort()).toEqual(['headSha', 'status', 'title', 'updatedAt']);
  });

  it('needsDiffStats is true only for fully zeroed stats', () => {
    expect(needsDiffStats({ additions: 0, deletions: 0, filesCount: 0 })).toBe(true);
    expect(needsDiffStats({ additions: 0, deletions: 0, filesCount: 1 })).toBe(false);
  });

  it('latestScoreByPr keeps the first (newest) row per PR', () => {
    const m = latestScoreByPr([
      { prId: 'a', score: 90 },
      { prId: 'a', score: 10 },
      { prId: 'b', score: null },
    ]);
    expect(m.get('a')).toEqual({ score: 90 });
    expect(m.get('b')).toEqual({ score: null });
  });

  it('toPrListDto keeps the snake_case key order of the API and null defaults', () => {
    const dto = toPrListDto(row(), { review: undefined, totalCostUsd: undefined, findings: undefined, now: Date.now() });
    expect(Object.keys(dto)).toEqual([
      'id', 'number', 'title', 'author', 'branch', 'base', 'head_sha', 'additions', 'deletions',
      'files_count', 'status', 'opened_at', 'updated_at', 'score', 'total_cost_usd', 'findings',
    ]);
    expect(dto).toMatchObject({ score: null, total_cost_usd: null, findings: null, opened_at: '2026-06-01T00:00:00.000Z' });
  });

  it('toPersistedDetailDto maps files and commits', () => {
    const dto = toPersistedDetailDto(
      row({ body: 'Closes #1' }),
      [{ id: 'f', prId: 'pr-1', path: 'a.ts', additions: 1, deletions: 0, patch: null }],
      [{ id: 'c', prId: 'pr-1', sha: 's', message: 'm', author: 'x', committedAt: null }],
    );
    expect(dto.body).toBe('Closes #1');
    expect(dto.files).toEqual([{ path: 'a.ts', additions: 1, deletions: 0, patch: null }]);
    expect(dto.commits).toEqual([{ sha: 's', message: 'm', author: 'x', committed_at: null }]);
  });

  it('toReviewCommentInput pins the head sha and omits unset optionals', () => {
    expect(toReviewCommentInput('head', { path: 'a.ts', line: 3, body: 'x' })).toEqual({
      commitId: 'head',
      path: 'a.ts',
      line: 3,
      body: 'x',
    });
    expect(
      toReviewCommentInput('head', { path: 'a.ts', line: 3, body: 'x', side: 'LEFT', in_reply_to: 9 }),
    ).toMatchObject({ side: 'LEFT', inReplyTo: 9 });
  });
});
