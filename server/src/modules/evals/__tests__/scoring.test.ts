import { describe, it, expect } from 'vitest';
import type { EvalCaseSnapshot, EvalScoredFinding } from '@devdigest/shared';
import { aggregate, matches, normalizePath, overlaps, scoreCase } from '../scoring.js';

const f = (file: string, start: number, end = start): EvalScoredFinding => ({
  file,
  start_line: start,
  end_line: end,
  severity: 'CRITICAL',
  category: 'security',
  title: 't',
});

const kase = (expectations: EvalCaseSnapshot['expectations']): EvalCaseSnapshot => ({
  id: 'c1',
  name: 'c1',
  input_diff: '',
  expectations,
});

describe('scoring — match rule (same file + overlapping lines)', () => {
  it('normalizes git prefixes and leading ./ /', () => {
    expect(normalizePath('b/src/a.ts')).toBe('src/a.ts');
    expect(normalizePath('./src/a.ts')).toBe('src/a.ts');
    expect(normalizePath('/src/a.ts')).toBe('src/a.ts');
    expect(normalizePath('src\\a.ts')).toBe('src/a.ts');
  });

  it('overlap is inclusive on both ends', () => {
    expect(overlaps(10, 12, 12, 20)).toBe(true);
    expect(overlaps(10, 12, 13, 20)).toBe(false);
    expect(overlaps(5, 5, 1, 10)).toBe(true);
  });

  it('must_find counts when file matches and lines overlap', () => {
    const exp = { kind: 'must_find' as const, file: 'src/config.ts', start_line: 12, end_line: 12 };
    expect(matches(f('b/src/config.ts', 11, 13), exp)).toBe(true);
    expect(matches(f('src/config.ts', 13, 14), exp)).toBe(false); // right file, wrong lines
    expect(matches(f('src/other.ts', 12), exp)).toBe(false); // right lines, wrong file
  });

  it('a must_find with a category needs a finding of that category (off-topic comment does not count)', () => {
    const exp = { kind: 'must_find' as const, file: 'src/hook.ts', start_line: 5, end_line: 9, category: 'security' as const };
    expect(matches(f('src/hook.ts', 6), exp)).toBe(true);
    expect(matches({ ...f('src/hook.ts', 6), category: 'docs' as never, title: 'Missing JSDoc' }, exp)).toBe(false);
    expect(matches({ ...f('src/hook.ts', 6), category: null }, exp)).toBe(false);
    // no category in the expectation → location only
    expect(matches({ ...f('src/hook.ts', 6), category: 'style' as never }, { ...exp, category: undefined })).toBe(true);
  });

  it('must_not_flag stays location-only: any finding there is a false positive', () => {
    const exp = { kind: 'must_not_flag' as const, file: 'src/a.ts', start_line: 1, end_line: 3, category: 'security' as const };
    expect(matches({ ...f('src/a.ts', 2), category: 'style' as never }, exp)).toBe(true);
  });
});

describe('scoring — case and run metrics', () => {
  it('a matched must_find passes the case and gives recall 1', () => {
    const c = kase([{ kind: 'must_find', file: 'a.ts', start_line: 5, end_line: 6 }]);
    const out = { findings: [f('a.ts', 6, 8)], dropped: [] };
    const s = scoreCase(c, out);
    expect(s.status).toBe('passed');
    expect(s.matched).toEqual([{ expectation_index: 0, finding_indexes: [0] }]);
    const m = aggregate([{ status: s.status, score: s, outcome: out }]);
    expect(m.recall).toBe(1);
    expect(m.precision).toBe(1);
    expect(m.cases_passed).toBe(1);
  });

  it('a missed must_find fails the case and lowers recall', () => {
    const c = kase([{ kind: 'must_find', file: 'a.ts', start_line: 5, end_line: 6 }]);
    const out = { findings: [f('a.ts', 40)], dropped: [] };
    const s = scoreCase(c, out);
    expect(s.status).toBe('failed');
    expect(aggregate([{ status: s.status, score: s, outcome: out }]).recall).toBe(0);
  });

  it('must_not_flag hit is a false positive: lowers precision and fails the case', () => {
    const hit = kase([
      { kind: 'must_find', file: 'p.tsx', start_line: 8, end_line: 8 },
      { kind: 'must_not_flag', file: 'p.tsx', start_line: 4, end_line: 4 },
    ]);
    const clean = { findings: [f('p.tsx', 8)], dropped: [] };
    const noisy = { findings: [f('p.tsx', 8), f('p.tsx', 4)], dropped: [] };
    const sClean = scoreCase(hit, clean);
    const sNoisy = scoreCase(hit, noisy);
    expect(sClean.status).toBe('passed');
    expect(sNoisy.status).toBe('failed');
    expect(sNoisy.false_positives).toEqual([{ expectation_index: 1, finding_indexes: [1] }]);
    const mClean = aggregate([{ status: sClean.status, score: sClean, outcome: clean }]);
    const mNoisy = aggregate([{ status: sNoisy.status, score: sNoisy, outcome: noisy }]);
    expect(mClean.precision).toBe(1);
    expect(mNoisy.precision).toBe(0.5);
    expect(mNoisy.recall).toBe(1); // recall is not affected by the false positive
  });

  it('unlabeled findings do not change precision', () => {
    const c = kase([{ kind: 'must_find', file: 'a.ts', start_line: 1, end_line: 1 }]);
    const out = { findings: [f('a.ts', 1), f('a.ts', 50), f('b.ts', 3)], dropped: [] };
    const s = scoreCase(c, out);
    expect(aggregate([{ status: s.status, score: s, outcome: out }]).precision).toBe(1);
  });

  it('grounding pass rate and invalid citations come from dropped findings', () => {
    const c = kase([{ kind: 'must_find', file: 'a.ts', start_line: 1, end_line: 1 }]);
    const out = {
      findings: [f('a.ts', 1)],
      dropped: [
        { finding: f('a.ts', 999), reason: 'outside hunk' },
        { finding: f('ghost.ts', 1), reason: 'file not in diff' },
      ],
    };
    const s = scoreCase(c, out);
    const m = aggregate([{ status: s.status, score: s, outcome: out }]);
    expect(m.invalid_citations).toBe(2);
    expect(m.grounding_pass_rate).toBeCloseTo(1 / 3);
  });

  it('empty denominators are null, errors count in cases_total only', () => {
    const onlyNotFlag = kase([{ kind: 'must_not_flag', file: 'a.ts', start_line: 1, end_line: 3 }]);
    const out = { findings: [], dropped: [] };
    const s = scoreCase(onlyNotFlag, out);
    expect(s.status).toBe('passed');
    const m = aggregate([{ status: s.status, score: s, outcome: out }, { status: 'error' }]);
    expect(m.recall).toBeNull();
    expect(m.precision).toBeNull();
    expect(m.grounding_pass_rate).toBeNull();
    expect(m.cases_total).toBe(2);
    expect(m.cases_passed).toBe(1);
  });
});
