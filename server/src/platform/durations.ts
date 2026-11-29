import parse from 'parse-duration';

/**
 * Human-friendly durations for env settings, e.g. LLM_CALL_TIMEOUT=45s.
 * Returns milliseconds for `withTimeout` / `withRetry`.
 */
const cache = new Map<string, number>();

export function parseDurationMs(input: string | undefined, fallbackMs: number): number {
  if (!input) return fallbackMs;
  const hit = cache.get(input);
  if (hit !== undefined) return hit;
  const value = parse(input) || 0;
  cache.set(input, value);
  return value;
}

/** Timeout for one LLM call, from LLM_CALL_TIMEOUT (default 60s). */
export function llmCallTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  return parseDurationMs(env.LLM_CALL_TIMEOUT, 60_000);
}

/** Retry backoff ceiling, from LLM_RETRY_MAX_DELAY (default 8s). */
export function retryMaxDelayMs(env: NodeJS.ProcessEnv = process.env): number {
  const ms = parseDurationMs(env.LLM_RETRY_MAX_DELAY, 8_000);
  return ms * 1000;
}
