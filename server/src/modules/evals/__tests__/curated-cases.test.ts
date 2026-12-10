import { describe, it, expect } from 'vitest';
import { EvalCaseUpsert, type Finding } from '@devdigest/shared';
import { groundFindings } from '@devdigest/reviewer-core';
import { parseUnifiedDiff } from '../../../adapters/git/diff-parser.js';
import { CURATED_SECURITY_CASES } from '../fixtures/curated-cases.js';

describe('curated gold set', () => {
  it('has ≥ 8 valid cases with both expectation kinds', () => {
    expect(CURATED_SECURITY_CASES.length).toBeGreaterThanOrEqual(8);
    for (const c of CURATED_SECURITY_CASES) expect(() => EvalCaseUpsert.parse(c)).not.toThrow();
    const kinds = CURATED_SECURITY_CASES.flatMap((c) => c.expectations.map((e) => e.kind));
    expect(kinds.filter((k) => k === 'must_find').length).toBeGreaterThanOrEqual(5);
    expect(kinds.filter((k) => k === 'must_not_flag').length).toBeGreaterThanOrEqual(2);
    expect(new Set(CURATED_SECURITY_CASES.map((c) => c.name)).size).toBe(CURATED_SECURITY_CASES.length);
  });

  it('every expectation sits inside a diff hunk (a perfect answer would pass grounding)', () => {
    for (const c of CURATED_SECURITY_CASES) {
      const diff = parseUnifiedDiff(c.input_diff);
      const asFindings: Finding[] = c.expectations.map((e, i) => ({
        id: `${c.name}-${i}`, severity: 'WARNING', category: 'bug', title: 't', file: e.file,
        start_line: e.start_line, end_line: e.end_line, rationale: 'r', confidence: 1,
      }));
      const g = groundFindings(asFindings, diff);
      expect(g.dropped, c.name).toEqual([]);
    }
  });
});
