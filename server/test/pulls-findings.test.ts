import { describe, it, expect } from 'vitest';
import { findingCountsByPr } from '../src/modules/pulls/findings.js';

describe('findingCountsByPr', () => {
  it('counts findings per severity for each PR across runs', () => {
    const out = findingCountsByPr([
      { prId: 'pr-1', severity: 'CRITICAL' },
      { prId: 'pr-1', severity: 'WARNING' },
      { prId: 'pr-1', severity: 'WARNING' },
      { prId: 'pr-2', severity: 'SUGGESTION' },
    ]);
    expect(out.get('pr-1')).toEqual({ CRITICAL: 1, WARNING: 2 });
    expect(out.get('pr-2')).toEqual({ SUGGESTION: 1 });
  });

  it('leaves PRs without findings absent', () => {
    expect(findingCountsByPr([]).size).toBe(0);
  });
});
