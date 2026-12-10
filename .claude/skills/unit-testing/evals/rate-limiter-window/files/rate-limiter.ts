export interface RateLimiter {
  tryAcquire(key: string): boolean;
  remaining(key: string): number;
}

export function createRateLimiter(limit: number, windowMs: number): RateLimiter {
  const hits = new Map<string, number[]>();

  function prune(key: string): number[] {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    hits.set(key, recent);
    return recent;
  }

  return {
    tryAcquire(key) {
      const recent = prune(key);
      if (recent.length >= limit) return false;
      recent.push(Date.now());
      return true;
    },
    remaining(key) {
      return Math.max(0, limit - prune(key).length);
    },
  };
}
