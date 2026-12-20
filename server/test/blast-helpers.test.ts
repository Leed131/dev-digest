import { describe, it, expect } from 'vitest';
import { BlastRadius, BlastRadiusResponse } from '@devdigest/shared';
import { toBlastRadius, buildSummary } from '../src/modules/blast/helpers.js';
import { MAX_CALLERS_PER_SYMBOL } from '../src/modules/blast/constants.js';
import type { BlastResult, BlastCallerRow } from '../src/modules/repo-intel/types.js';

const limits = { maxCallersPerSymbol: MAX_CALLERS_PER_SYMBOL };
const caller = (file: string, via: string, rank: number, line = 1, symbol = 'fn'): BlastCallerRow => ({
  file,
  symbol,
  viaSymbol: via,
  line,
  rank,
});
const base = (over: Partial<BlastResult> = {}): BlastResult => ({
  changedSymbols: [
    { file: 'src/a.ts', name: 'alpha', kind: 'function' },
    { file: 'src/b.ts', name: 'beta', kind: 'function' },
  ],
  callers: [],
  impactedEndpoints: [],
  ...over,
});

describe('toBlastRadius', () => {
  it('groups callers by viaSymbol and orders groups by top rank', () => {
    const out = toBlastRadius(
      base({ callers: [caller('x.ts', 'alpha', 0.1), caller('y.ts', 'beta', 0.9), caller('z.ts', 'beta', 0.5)] }),
      limits,
    );
    expect(out.downstream.map((d) => d.symbol)).toEqual(['beta', 'alpha']);
    expect(out.downstream[0]!.callers.map((c) => c.file)).toEqual(['y.ts', 'z.ts']);
  });

  it('drops callers located in the declaration file and duplicates', () => {
    const out = toBlastRadius(
      base({ callers: [caller('src/a.ts', 'alpha', 1), caller('x.ts', 'alpha', 1), caller('x.ts', 'alpha', 1)] }),
      limits,
    );
    expect(out.downstream).toHaveLength(1);
    expect(out.downstream[0]!.callers).toEqual([{ name: 'fn', file: 'x.ts', line: 1 }]);
  });

  it('sorts by rank desc, file asc, line asc and caps each group', () => {
    const callers = [caller('b.ts', 'alpha', 1, 5), caller('a.ts', 'alpha', 1, 9), caller('a.ts', 'alpha', 1, 2), caller('c.ts', 'alpha', 2, 1)];
    const out = toBlastRadius(base({ callers }), { maxCallersPerSymbol: 3 });
    expect(out.downstream[0]!.callers.map((c) => `${c.file}:${c.line}`)).toEqual(['c.ts:1', 'a.ts:2', 'a.ts:9']);
    expect(out.limits).toEqual({ max_callers_per_symbol: 3 });
  });

  it('attributes endpoints and crons per group from factsByFile', () => {
    const out = toBlastRadius(
      base({
        callers: [caller('x.ts', 'alpha', 1), caller('y.ts', 'beta', 1)],
        impactedEndpoints: ['GET /a', 'POST /b'],
        factsByFile: {
          'x.ts': { endpoints: ['GET /a'], crons: ['0 * * * *'] },
          'y.ts': { endpoints: ['POST /b'], crons: [] },
        },
      }),
      limits,
    );
    const a = out.downstream.find((d) => d.symbol === 'alpha')!;
    const b = out.downstream.find((d) => d.symbol === 'beta')!;
    expect(a.endpoints_affected).toEqual(['GET /a']);
    expect(a.crons_affected).toEqual(['0 * * * *']);
    expect(b.endpoints_affected).toEqual(['POST /b']);
    expect(b.crons_affected).toEqual([]);
    expect(out.impacted_endpoints).toEqual(['GET /a', 'POST /b']);
    expect(a.callers[0]!.crons).toEqual(['0 * * * *']);
    expect(b.callers[0]!.crons).toBeUndefined();
  });

  it('adds per-caller endpoints from the caller file facts and omits them when empty', () => {
    const out = toBlastRadius(
      base({
        callers: [caller('x.ts', 'alpha', 2), caller('y.ts', 'alpha', 1)],
        factsByFile: {
          'x.ts': { endpoints: ['POST /b', 'GET /a', 'GET /a'], crons: [] },
          'y.ts': { endpoints: [], crons: [] },
        },
      }),
      limits,
    );
    const [first, second] = out.downstream[0]!.callers;
    expect(first).toEqual({ name: 'fn', file: 'x.ts', line: 1, endpoints: ['GET /a', 'POST /b'] });
    expect(second).toEqual({ name: 'fn', file: 'y.ts', line: 1 });
    expect(BlastRadius.safeParse(out).success).toBe(true);
  });

  it('fallback without factsByFile: a single group gets the endpoints', () => {
    const out = toBlastRadius(
      base({ callers: [caller('x.ts', 'alpha', 0)], impactedEndpoints: ['GET /a'], degraded: true, reason: 'no_data' }),
      limits,
    );
    expect(out.downstream[0]!.endpoints_affected).toEqual(['GET /a']);
    expect(out.downstream[0]!.crons_affected).toEqual([]);
  });

  it('fallback with 2+ groups: endpoints only in impacted_endpoints', () => {
    const out = toBlastRadius(
      base({
        callers: [caller('x.ts', 'alpha', 0), caller('y.ts', 'beta', 0)],
        impactedEndpoints: ['GET /a'],
        degraded: true,
        reason: 'no_data',
      }),
      limits,
    );
    expect(out.downstream.every((d) => d.endpoints_affected.length === 0)).toBe(true);
    expect(out.impacted_endpoints).toEqual(['GET /a']);
    expect(out.summary).toContain('1 endpoint(s)');
  });

  it('keeps symbols without callers in changed_symbols only', () => {
    const out = toBlastRadius(base({ callers: [caller('x.ts', 'alpha', 1)] }), limits);
    expect(out.changed_symbols.map((s) => s.name)).toEqual(['alpha', 'beta']);
    expect(out.downstream.map((d) => d.symbol)).toEqual(['alpha']);
  });

  it('builds exact summaries, with the degraded suffix', () => {
    const ok = toBlastRadius(
      base({
        callers: [caller('x.ts', 'alpha', 1), caller('x.ts', 'beta', 1, 3), caller('y.ts', 'beta', 1)],
        factsByFile: { 'x.ts': { endpoints: ['GET /a'], crons: ['@daily'] }, 'y.ts': { endpoints: [], crons: [] } },
      }),
      limits,
    );
    expect(ok.summary).toBe('2 changed symbol(s), 3 caller(s) in 2 file(s), 1 endpoint(s), 1 cron(s)');
    expect(ok.degraded).toBe(false);
    expect(ok.reason).toBeUndefined();

    const bad = toBlastRadius(base({ degraded: true, reason: 'index_failed' }), limits);
    expect(bad.summary).toBe('2 changed symbol(s), 0 caller(s) in 0 file(s), 0 endpoint(s), 0 cron(s) (degraded: index_failed)');
    expect(bad.degraded).toBe(true);
    expect(bad.reason).toBe('index_failed');
    expect(buildSummary({ symbols: 0, callers: 0, files: 0, endpoints: 0, crons: 0 }, false)).toBe(
      '0 changed symbol(s), 0 caller(s) in 0 file(s), 0 endpoint(s), 0 cron(s)',
    );
  });

  it('validates against the contract and still parses legacy payloads', () => {
    const out = toBlastRadius(base({ callers: [caller('x.ts', 'alpha', 1)] }), limits);
    expect(() => BlastRadiusResponse.parse(out)).not.toThrow();
    expect(() =>
      BlastRadius.parse({ changed_symbols: [], downstream: [], summary: 'legacy' }),
    ).not.toThrow();
  });
});
