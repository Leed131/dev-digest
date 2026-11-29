import { describe, it, expect } from 'vitest';
import { SmartDiff } from '@devdigest/shared';
import { buildSmartDiff, latestReviewsPerAgent, type ReviewWithFindings } from '../src/modules/smart-diff/helpers.js';

const at = (s: string) => new Date(`2026-11-29T${s}Z`);
const finding = (file: string, startLine: number, dismissed = false) => ({
  file,
  startLine,
  dismissedAt: dismissed ? at('12:00:00') : null,
});
const review = (
  id: string,
  agentId: string | null,
  time: string,
  findings: ReviewWithFindings['findings'],
): ReviewWithFindings => ({ id, agentId, createdAt: at(time), findings });

const files = [
  { path: 'pnpm-lock.yaml', additions: 10, deletions: 2 },
  { path: 'README.md', additions: 1, deletions: 0 },
  { path: 'src/a.ts', additions: 5, deletions: 1 },
  { path: 'src/a.test.ts', additions: 3, deletions: 0 },
];

describe('buildSmartDiff', () => {
  it('omits empty groups and keeps the fixed role order', () => {
    const out = buildSmartDiff(files, []);
    expect(out.groups.map((g) => g.role)).toEqual(['core', 'tests', 'docs', 'boilerplate']);
  });

  it('works with zero reviews and passes the contract', () => {
    const out = buildSmartDiff(files, []);
    expect(SmartDiff.parse(out)).toEqual(out);
    expect(out.groups.flatMap((g) => g.files).every((f) => f.finding_lines.length === 0)).toBe(true);
  });

  it('sums total_lines and never proposes splits', () => {
    const out = buildSmartDiff(files, []);
    expect(out.split_suggestion).toEqual({ too_big: false, total_lines: 22, proposed_splits: [] });
  });

  it('uses the newest review per agent, drops dismissed, dedups and sorts', () => {
    const out = buildSmartDiff(files, [
      review('old', 'a1', '10:00:00', [finding('src/a.ts', 99)]),
      review('new', 'a1', '11:00:00', [
        finding('src/a.ts', 9),
        finding('src/a.ts', 3),
        finding('src/a.ts', 9),
        finding('src/a.ts', 4, true),
      ]),
      review('other', 'a2', '09:00:00', [finding('src/a.ts', 5)]),
    ]);
    const core = out.groups.find((g) => g.role === 'core')!;
    expect(core.files[0]!.finding_lines).toEqual([3, 5, 9]);
  });

  it('ignores findings for files outside the PR', () => {
    const out = buildSmartDiff(files, [review('r', 'a1', '10:00:00', [finding('other/file.ts', 1)])]);
    expect(out.groups.flatMap((g) => g.files).flatMap((f) => f.finding_lines)).toEqual([]);
  });
});

describe('latestReviewsPerAgent', () => {
  it('keeps each null-agent review separately', () => {
    const out = latestReviewsPerAgent([review('x', null, '10:00:00', []), review('y', null, '11:00:00', [])]);
    expect(out.map((r) => r.id).sort()).toEqual(['x', 'y']);
  });
});
