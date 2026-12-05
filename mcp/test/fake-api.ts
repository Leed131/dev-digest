import type { ApiAgent, ApiBlastRadius, ApiConventionsState, ApiPull, ApiRepo, ApiReview, ApiRunSummary, FetchLike } from '../src/api-client.js';

/** In-memory stand-in for the DevDigest Fastify API (only the routes the MCP server calls). */
export interface FakeState {
  agents: ApiAgent[];
  repos: ApiRepo[];
  pulls: Record<string, ApiPull[]>;
  runs: Record<string, ApiRunSummary[]>;
  reviews: Record<string, ApiReview[]>;
  conventions: Record<string, ApiConventionsState>;
  /** Blast radius per PR id; a missing entry answers 404 like the real API. */
  blast: Record<string, ApiBlastRadius>;
  /** Called on POST /pulls/:id/review; return the created run. */
  onReview?: (prId: string, agentId: string) => ApiRunSummary;
  calls: string[];
  down?: boolean;
}

export function baseState(): FakeState {
  return {
    agents: [
      { id: 'a-sec', name: 'Security Reviewer', description: 'Finds injection and secrets', provider: 'openrouter', model: 'deepseek/deepseek-v4-flash', enabled: true, skills_count: 2 },
      { id: 'a-test', name: 'Test Quality', description: 'Checks tests', provider: 'openrouter', model: 'x/y', enabled: false, skills_count: 4 },
    ],
    repos: [{ id: 'r1', owner: 'Leed131', name: 'dev-digest', full_name: 'Leed131/dev-digest' }],
    pulls: { r1: [{ id: 'p3', number: 3, title: 'Add login', status: 'needs_review' }] },
    runs: { p3: [] },
    reviews: { p3: [] },
    conventions: { r1: { conventions: [], last_scan_at: null } },
    blast: {},
    calls: [],
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

export function fakeFetch(state: FakeState): FetchLike {
  return async (input, init) => {
    if (state.down) throw new TypeError('fetch failed');
    const url = new URL(input);
    const method = init?.method ?? 'GET';
    const path = url.pathname;
    state.calls.push(`${method} ${path}`);
    let m: RegExpMatchArray | null;
    if (method === 'GET' && path === '/agents') return json(state.agents);
    if (method === 'GET' && path === '/repos') return json(state.repos);
    if (method === 'GET' && (m = path.match(/^\/repos\/([^/]+)\/pulls$/))) return json(state.pulls[m[1]!] ?? []);
    if (method === 'GET' && (m = path.match(/^\/repos\/([^/]+)\/conventions$/))) return json(state.conventions[m[1]!]);
    if (method === 'GET' && (m = path.match(/^\/pulls\/([^/]+)\/blast$/))) {
      const blast = state.blast[m[1]!];
      return blast ? json(blast) : json({ error: { code: 'not_found', message: 'Pull request not found' } }, 404);
    }
    if (method === 'GET' && (m = path.match(/^\/pulls\/([^/]+)\/runs$/))) return json(state.runs[m[1]!] ?? []);
    if (method === 'GET' && (m = path.match(/^\/pulls\/([^/]+)\/reviews$/))) return json(state.reviews[m[1]!] ?? []);
    if (method === 'POST' && (m = path.match(/^\/pulls\/([^/]+)\/review$/))) {
      const { agentId } = JSON.parse(String(init?.body)) as { agentId: string };
      const agent = state.agents.find((a) => a.id === agentId);
      if (!agent) return json({ error: { code: 'not_found', message: 'Agent not found' } }, 404);
      const run = state.onReview!(m[1]!, agentId);
      (state.runs[m[1]!] ??= []).unshift(run);
      return json({ pr_id: m[1], runs: [{ run_id: run.run_id, agent_id: agentId, agent_name: agent.name }], reviews: [] });
    }
    return json({ error: { code: 'not_found', message: `No route ${method} ${path}` } }, 404);
  };
}

export function run(partial: Partial<ApiRunSummary> & { run_id: string }): ApiRunSummary {
  return {
    agent_id: 'a-sec',
    agent_name: 'Security Reviewer',
    model: 'deepseek/deepseek-v4-flash',
    status: 'running',
    error: null,
    duration_ms: null,
    cost_usd: null,
    findings_count: null,
    ran_at: null,
    ...partial,
  };
}

export function review(partial: Partial<ApiReview> & { run_id: string }): ApiReview {
  return {
    id: `rev-${partial.run_id}`,
    agent_id: 'a-sec',
    agent_name: 'Security Reviewer',
    kind: 'review',
    verdict: 'request_changes',
    summary: 'SQL injection in login handler.',
    score: 25,
    model: 'deepseek/deepseek-v4-flash',
    created_at: '2026-12-02T10:00:00.000Z',
    cost_usd: 0.0012,
    findings: [
      { id: 'f1', severity: 'SUGGESTION', category: 'style', title: 'Rename var', file: 'src/a.ts', start_line: 3, end_line: 3, rationale: 'Clearer name.', suggestion: null, confidence: 0.5, dismissed_at: null },
      { id: 'f2', severity: 'CRITICAL', category: 'security', title: 'SQL injection', file: 'src/login.ts', start_line: 10, end_line: 14, rationale: 'User input concatenated into SQL.', suggestion: 'Use a parameterized query.', confidence: 0.9, dismissed_at: null },
      { id: 'f3', severity: 'WARNING', category: 'bug', title: 'Dismissed one', file: 'src/b.ts', start_line: 1, end_line: 2, rationale: 'x', suggestion: null, confidence: 0.7, dismissed_at: '2026-12-02T11:00:00.000Z' },
    ],
    ...partial,
  };
}
