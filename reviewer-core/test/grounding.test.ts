/**
 * Grounding gate — line-range validation. A finding must cite a sane, 1-based
 * range; a huge range (1..1e9) used to "intersect" every changed file and the
 * line-by-line loop could hang the process.
 */
import { describe, it, expect } from 'vitest';
import type { Finding, UnifiedDiff } from '@devdigest/shared';
import { groundFindings, MAX_FINDING_RANGE } from '../src/index.js';
import { rangeIntersects } from '../src/grounding.js';

const diff: UnifiedDiff = {
  raw: '',
  files: [
    {
      path: 'src/a.ts',
      additions: 3,
      deletions: 0,
      hunks: [
        { file: 'src/a.ts', oldStart: 10, oldLines: 0, newStart: 10, newLines: 3, newLineNumbers: [10, 11, 12] },
        { file: 'src/a.ts', oldStart: 500, oldLines: 0, newStart: 500, newLines: 1, newLineNumbers: [500] },
      ],
    },
  ],
};

function finding(start: number, end: number, extra: Partial<Finding> = {}): Finding {
  return {
    id: `f-${start}-${end}`,
    severity: 'WARNING',
    category: 'bug',
    title: 't',
    file: 'src/a.ts',
    start_line: start,
    end_line: end,
    rationale: 'r',
    confidence: 0.9,
    kind: 'finding',
    ...extra,
  } as Finding;
}

describe('groundFindings — line ranges', () => {
  const cases: { name: string; start: number; end: number; kept: boolean; reason?: RegExp }[] = [
    { name: 'single changed line', start: 11, end: 11, kept: true },
    { name: 'range overlapping a hunk', start: 5, end: 10, kept: true },
    { name: 'reversed range overlapping a hunk', start: 12, end: 3, kept: true },
    { name: 'range at exactly the max width', start: 1, end: MAX_FINDING_RANGE, kept: true },
    { name: 'range outside every hunk', start: 20, end: 30, kept: false, reason: /do not intersect/ },
    { name: 'huge range 1..1e9', start: 1, end: 1e9, kept: false, reason: /spans .* lines \(max 200\)/ },
    { name: 'one line over the max width', start: 1, end: MAX_FINDING_RANGE + 1, kept: false, reason: /max 200/ },
    { name: 'start 0', start: 0, end: 11, kept: false, reason: /invalid line range 0-11/ },
    { name: 'negative start', start: -5, end: 11, kept: false, reason: /1-based/ },
    { name: 'non-integer line', start: 10.5, end: 11, kept: false, reason: /1-based integers/ },
  ];

  for (const c of cases) {
    it(`${c.kept ? 'keeps' : 'drops'}: ${c.name}`, () => {
      const res = groundFindings([finding(c.start, c.end)], diff);
      expect(res.kept).toHaveLength(c.kept ? 1 : 0);
      expect(res.dropped).toHaveLength(c.kept ? 0 : 1);
      if (c.reason) {
        expect(res.dropped[0]!.reason).toMatch(c.reason);
        expect(res.dropped[0]!.reason).toContain("'src/a.ts'");
      }
    });
  }

  it('MAX_FINDING_RANGE is 200 lines', () => {
    expect(MAX_FINDING_RANGE).toBe(200);
  });

  it('full-file kinds still only need the file to be present', () => {
    const res = groundFindings([finding(1, 1e9, { kind: 'secret_leak' })], diff);
    expect(res.kept).toHaveLength(1);
  });

  it('returns quickly for a pathological range (no per-line loop)', () => {
    const t0 = Date.now();
    groundFindings([finding(1, Number.MAX_SAFE_INTEGER)], diff);
    expect(Date.now() - t0).toBeLessThan(100);
  });
});

describe('rangeIntersects', () => {
  const lines = new Set([10, 11, 12, 500]);
  const cases: [number, number, boolean][] = [
    [11, 11, true],
    [13, 499, false], // wider than the set → iterates the set
    [13, 500, true],
    [1, 9, false],
    [12, 10, true], // reversed
  ];
  for (const [s, e, want] of cases) {
    it(`${s}-${e} → ${want}`, () => {
      expect(rangeIntersects(lines, s, e)).toBe(want);
    });
  }
});
