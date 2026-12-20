/**
 * Typed client for the DevDigest Fastify API — the ONLY way this MCP server
 * touches DevDigest. It deliberately exposes a closed set of calls: reads, plus
 * one write (`POST /pulls/:id/review`). There is no generic `request(path)`,
 * so a tool cannot delete runs, edit agents or dismiss findings even if a model
 * asks for it. That is the real permission boundary; tool annotations are hints.
 */

/** Shapes below mirror the API JSON (snake_case). Only the fields we read. */
export interface ApiAgent {
  id: string;
  name: string;
  description: string;
  provider: string;
  model: string;
  enabled: boolean;
  skills_count?: number | null;
}

export interface ApiRepo {
  id: string;
  owner: string;
  name: string;
  full_name: string;
}

export interface ApiPull {
  id?: string | null;
  number: number;
  title: string;
  status: string;
}

export interface ApiRunTarget {
  run_id: string;
  agent_id: string;
  agent_name: string;
}

export interface ApiRunSummary {
  run_id: string;
  agent_id: string | null;
  agent_name: string | null;
  model: string | null;
  status: string | null; // running | done | failed | cancelled
  error: string | null;
  duration_ms: number | null;
  cost_usd?: number | null;
  findings_count: number | null;
  ran_at: string | null;
}

export type Severity = 'CRITICAL' | 'WARNING' | 'SUGGESTION';

export interface ApiFinding {
  id: string;
  severity: Severity;
  category: string;
  title: string;
  file: string;
  start_line: number;
  end_line: number;
  rationale: string;
  suggestion?: string | null;
  confidence: number;
  dismissed_at: string | null;
}

export interface ApiReview {
  id: string;
  agent_id: string | null;
  run_id: string | null;
  agent_name?: string | null;
  kind: 'summary' | 'review';
  verdict: 'request_changes' | 'approve' | 'comment' | null;
  summary: string | null;
  score: number | null;
  model: string | null;
  created_at: string;
  cost_usd?: number | null;
  findings: ApiFinding[];
}

export interface ApiConvention {
  id: string;
  rule: string;
  category: string;
  evidence_path: string;
  evidence_line: number | null;
  confidence: number;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface ApiConventionsState {
  conventions: ApiConvention[];
  last_scan_at: string | null;
}

export interface ApiBlastRadius {
  changed_symbols: { name: string; file: string; kind: string }[];
  downstream: {
    symbol: string;
    callers: { name: string; file: string; line: number }[];
    endpoints_affected: string[];
    crons_affected: string[];
  }[];
  summary: string;
  degraded?: boolean;
  reason?: 'flag_off' | 'index_failed' | 'index_partial' | 'repo_too_large' | 'no_data';
  /** Flat union of impacted endpoints ("METHOD /path"). */
  impacted_endpoints?: string[];
  limits?: { max_callers_per_symbol: number };
}

/** A failed API call. `status` 0 = the API could not be reached at all. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ApiClientOptions {
  baseUrl: string;
  fetch?: FetchLike;
  /** Allow a non-loopback API host (off by default: this is a local tool). */
  allowRemote?: boolean;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Validate the API base URL; refuses non-http(s) and, by default, remote hosts. */
export function normalizeBaseUrl(raw: string, allowRemote = false): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`DEVDIGEST_API_URL is not a valid URL: ${raw}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`DEVDIGEST_API_URL must be http(s), got ${url.protocol}`);
  }
  if (!allowRemote && !LOOPBACK_HOSTS.has(url.hostname)) {
    throw new Error(
      `DEVDIGEST_API_URL must point to this machine (localhost), got ${url.hostname}. ` +
        'Set DEVDIGEST_MCP_ALLOW_REMOTE=1 only if you really run the API elsewhere.',
    );
  }
  return url.origin;
}

export class DevDigestApi {
  readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(opts: ApiClientOptions) {
    this.baseUrl = normalizeBaseUrl(opts.baseUrl, opts.allowRemote ?? false);
    this.fetchImpl = opts.fetch ?? ((input, init) => fetch(input, init));
  }

  listAgents(): Promise<ApiAgent[]> {
    return this.call('GET', '/agents');
  }

  listRepos(): Promise<ApiRepo[]> {
    return this.call('GET', '/repos');
  }

  /** Note: the API syncs open PRs from GitHub on this read. */
  listPulls(repoId: string): Promise<ApiPull[]> {
    return this.call('GET', `/repos/${enc(repoId)}/pulls`);
  }

  /** Starts one agent's run; the review itself completes in the background. */
  startReview(prId: string, agentId: string): Promise<{ runs: ApiRunTarget[] }> {
    return this.call('POST', `/pulls/${enc(prId)}/review`, { agentId });
  }

  listRuns(prId: string): Promise<ApiRunSummary[]> {
    return this.call('GET', `/pulls/${enc(prId)}/runs`);
  }

  listReviews(prId: string): Promise<ApiReview[]> {
    return this.call('GET', `/pulls/${enc(prId)}/reviews`);
  }

  getConventions(repoId: string): Promise<ApiConventionsState> {
    return this.call('GET', `/repos/${enc(repoId)}/conventions`);
  }

  /** Read-only: changed symbols, ranked callers, endpoints and crons from the repo-intel index. */
  getBlastRadius(prId: string): Promise<ApiBlastRadius> {
    return this.call('GET', `/pulls/${enc(prId)}/blast`);
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: body !== undefined ? { 'content-type': 'application/json' } : {},
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new ApiError(`DevDigest API is not reachable at ${this.baseUrl}.`, 0, 'network_error');
    }
    if (!res.ok) {
      let message = `${res.status} ${res.statusText}`.trim();
      let code: string | undefined;
      try {
        const json = (await res.json()) as { error?: { code?: string; message?: string } };
        if (json?.error) {
          code = json.error.code;
          message = json.error.message ?? message;
        }
      } catch {
        /* non-JSON error body */
      }
      throw new ApiError(message, res.status, code);
    }
    return (await res.json()) as T;
  }
}

function enc(id: string): string {
  return encodeURIComponent(id);
}
