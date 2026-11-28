/**
 * Backoff delay for retrying a failed LLM / GitHub call.
 *
 * attempt 1 → base, attempt 2 → base*2, … capped at maxMs. A Retry-After
 * header from the provider wins when it is present and larger.
 */
export interface RetryOptions {
  baseMs?: number;
  maxMs?: number;
  /** Seconds from a `Retry-After` response header, if any. */
  retryAfterSec?: number | null;
}

export function retryDelayMs(attempt: number, opts: RetryOptions = {}): number {
  const base = opts.baseMs ?? 500;
  const max = opts.maxMs ?? 30_000;
  if (!Number.isInteger(attempt) || attempt < 1) {
    throw new RangeError(`attempt must be a positive integer, got ${attempt}`);
  }
  const exp = base * 2 ** (attempt - 1);
  const delay = exp > max ? max : exp;
  if (opts.retryAfterSec != null && opts.retryAfterSec * 1000 > delay) {
    return Math.min(opts.retryAfterSec * 1000, max);
  }
  return delay;
}
