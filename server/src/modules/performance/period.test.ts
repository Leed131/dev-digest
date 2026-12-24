import { describe, expect, it } from 'vitest';
import { DAY_MS } from './constants.js';
import { PeriodQuery, resolvePeriod } from './period.js';

const NOW = new Date('2026-12-24T12:00:00.000Z');

describe('PeriodQuery', () => {
  it.each([
    ['only from', { from: '2026-12-01T00:00:00Z' }],
    ['reversed range', { from: '2026-12-02T00:00:00Z', to: '2026-12-01T00:00:00Z' }],
    ['days together with a range', { days: '1', from: '2026-12-01T00:00:00Z', to: '2026-12-02T00:00:00Z' }],
    ['a range over a year', { from: '2024-01-01T00:00:00Z', to: '2026-01-01T00:00:00Z' }],
    ['zero days', { days: '0' }],
    ['a date without time', { from: '2026-12-01', to: '2026-12-02' }],
  ])('rejects %s', (_name, query) => {
    expect(PeriodQuery.safeParse(query).success).toBe(false);
  });
});

describe('resolvePeriod', () => {
  it('defaults to the last 30 days', () => {
    const p = resolvePeriod(PeriodQuery.parse({}), NOW);
    expect(p).toEqual({ from: new Date(NOW.getTime() - 30 * DAY_MS), to: NOW });
  });

  it('keeps a past range as given', () => {
    const p = resolvePeriod(PeriodQuery.parse({ from: '2026-12-01T00:00:00+01:00', to: '2026-12-08T00:00:00+01:00' }), NOW);
    expect(p).toEqual({ from: new Date('2026-11-30T23:00:00Z'), to: new Date('2026-12-07T23:00:00Z') });
  });

  it('ends a range that includes today now', () => {
    const p = resolvePeriod(PeriodQuery.parse({ from: '2026-12-20T00:00:00Z', to: '2026-12-25T00:00:00Z' }), NOW);
    expect(p.to).toEqual(NOW);
  });
});
