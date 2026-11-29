import { describe, expect, it } from 'vitest';
import { llmCallTimeoutMs, parseDurationMs } from '../src/platform/durations.js';

describe('parseDurationMs', () => {
  it('parses human durations', () => {
    expect(parseDurationMs('30s', 1)).toBe(30_000);
    expect(parseDurationMs('2m', 1)).toBe(120_000);
  });

  it('uses the fallback when unset', () => {
    expect(llmCallTimeoutMs({})).toBe(60_000);
  });
});
