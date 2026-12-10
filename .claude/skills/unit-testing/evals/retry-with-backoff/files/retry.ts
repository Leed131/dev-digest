export interface RetryOptions {
  retries: number;
  baseDelayMs: number;
}

export async function fetchJsonWithRetry<T>(
  url: string,
  opts: RetryOptions,
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    try {
      const res = await fetchImpl(url);
      if (res.status >= 500) throw new Error(`server error ${res.status}`);
      if (!res.ok) throw Object.assign(new Error(`client error ${res.status}`), { fatal: true });
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      if ((err as { fatal?: boolean }).fatal) throw err;
      if (attempt < opts.retries) {
        const delay = opts.baseDelayMs * 2 ** attempt;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError;
}
