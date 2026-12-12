import { describe, it, expect } from 'vitest';
import { retryDelayMs } from '../src/platform/retry-delay.js';

describe('retryDelayMs', () => {
  it('doubles the delay on each attempt', () => {
    expect(retryDelayMs(3)).toBe(2000);
  });
});
