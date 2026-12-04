import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { DevDigestApi, normalizeBaseUrl } from '../src/api-client.js';
import { createServer, SERVER_INSTRUCTIONS } from '../src/server.js';
import { baseState, fakeFetch, review, run, type FakeState } from './fake-api.js';

let state: FakeState;
let client: Client;
let clock: number;

async function connect(): Promise<void> {
  const api = new DevDigestApi({ baseUrl: 'http://localhost:3001', fetch: fakeFetch(state) });
  const server = createServer({
    api,
    pollIntervalMs: 1000,
    sleep: async (ms) => {
      clock += ms;
    },
    now: () => clock,
  });
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
}

async function call(name: string, args: Record<string, unknown> = {}): Promise<CallToolResult> {
  return (await client.callTool({ name, arguments: args })) as CallToolResult;
}

function text(res: CallToolResult): string {
  return res.content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
}

beforeEach(async () => {
  state = baseState();
  clock = 0;
  await connect();
});

afterEach(async () => {
  await client.close();
});

describe('tool surface', () => {
  it('exposes exactly the five DevDigest tools with schemas and hints', async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(['get_blast_radius', 'get_conventions', 'get_findings', 'list_agents', 'run_agent_on_pr']);
    for (const t of tools) {
      expect(t.description!.length).toBeLessThan(220);
      expect(t.inputSchema.type).toBe('object');
      expect(t.outputSchema).toBeDefined();
      const readOnly = t.annotations?.readOnlyHint;
      expect(readOnly).toBe(t.name !== 'run_agent_on_pr');
    }
    const run = tools.find((t) => t.name === 'run_agent_on_pr')!;
    expect(run.inputSchema.required).toEqual(['repo', 'pr', 'agent']);
  });

  it('lists tools by bare name under the server name "devdigest"', async () => {
    const { tools } = await client.listTools();
    for (const t of tools) expect(t.title).toBeUndefined();
    expect(client.getServerVersion()?.name).toBe('devdigest');
  });

  it('has portable schemas: no `type` arrays (Inspector schema lint)', async () => {
    const { tools } = await client.listTools();
    const typeArrays: string[] = [];
    const walk = (node: unknown, path: string): void => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray((node as { type?: unknown }).type)) typeArrays.push(path);
      for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`);
    };
    for (const t of tools) {
      walk(t.inputSchema, `${t.name}.input`);
      walk(t.outputSchema, `${t.name}.output`);
    }
    expect(typeArrays).toEqual([]);
  });

  it('sends short server instructions that say when to use DevDigest', () => {
    expect(client.getInstructions()).toBe(SERVER_INSTRUCTIONS);
    expect(SERVER_INSTRUCTIONS.split('. ').length).toBeLessThanOrEqual(2);
  });
});

describe('list_agents', () => {
  it('returns enabled agents by default, compactly', async () => {
    const res = await call('list_agents');
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toEqual({
      agents: [
        { id: 'a-sec', name: 'Security Reviewer', description: 'Finds injection and secrets', model: 'openrouter/deepseek/deepseek-v4-flash', enabled: true, skills: 2 },
      ],
    });
  });

  it('includes disabled agents on request and hints when none are enabled', async () => {
    expect(((await call('list_agents', { include_disabled: true })).structuredContent as { agents: unknown[] }).agents).toHaveLength(2);
    state.agents = state.agents.map((a) => ({ ...a, enabled: false }));
    const res = await call('list_agents');
    expect((res.structuredContent as { hint: string }).hint).toMatch(/include_disabled/);
  });
});

describe('run_agent_on_pr', () => {
  it('starts the run, waits for it, and returns the grounded verdict', async () => {
    let polls = 0;
    state.onReview = () => run({ run_id: 'run-1' });
    // Flip the run to done on the 3rd poll and persist its review.
    const origFetch = fakeFetch(state);
    const api = new DevDigestApi({
      baseUrl: 'http://localhost:3001',
      fetch: async (input, init) => {
        if (String(input).endsWith('/pulls/p3/runs') && ++polls === 3) {
          state.runs.p3![0] = { ...state.runs.p3![0]!, status: 'done', cost_usd: 0.0012 };
          state.reviews.p3 = [review({ run_id: 'run-1' })];
        }
        return origFetch(input, init);
      },
    });
    await client.close();
    const server = createServer({ api, pollIntervalMs: 1000, sleep: async (ms) => void (clock += ms), now: () => clock });
    const [c, s] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([server.connect(s), client.connect(c)]);

    const res = await call('run_agent_on_pr', { repo: 'leed131/dev-digest', pr: 3, agent: 'security-reviewer' });
    expect(res.isError).toBeFalsy();
    const v = res.structuredContent as Record<string, unknown>;
    expect(v).toMatchObject({
      repo: 'Leed131/dev-digest',
      pr: 3,
      run_id: 'run-1',
      agent: 'Security Reviewer',
      status: 'done',
      verdict: 'request_changes',
      has_critical: true,
      counts: { CRITICAL: 1, WARNING: 0, SUGGESTION: 1 },
      omitted: 0,
    });
    const findings = v.findings as { severity: string; location: string }[];
    expect(findings.map((f) => f.severity)).toEqual(['CRITICAL', 'SUGGESTION']);
    expect(findings[0]!.location).toBe('src/login.ts:10-14');
    expect(state.calls).toContain('POST /pulls/p3/review');
    expect(polls).toBe(3);
  });

  it('suggests list_agents for an unknown agent and does not start a run', async () => {
    const res = await call('run_agent_on_pr', { repo: 'Leed131/dev-digest', pr: 3, agent: 'Nope' });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/Agent "Nope" not found\. Available agents: Security Reviewer, Test Quality/);
    expect(text(res)).toMatch(/Next step: Call list_agents/);
    expect(state.calls.some((c) => c.startsWith('POST'))).toBe(false);
  });

  it('suggests gh pr list for an unknown PR', async () => {
    const res = await call('run_agent_on_pr', { repo: 'Leed131/dev-digest', pr: 99, agent: 'Security Reviewer' });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/PR #99 is not known.*Known PRs: #3/);
    expect(text(res)).toMatch(/gh pr list -R Leed131\/dev-digest/);
  });

  it('lists imported repos for an unknown repo', async () => {
    const res = await call('run_agent_on_pr', { repo: 'someone/else', pr: 3, agent: 'Security Reviewer' });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/not imported in DevDigest\. Imported repos: Leed131\/dev-digest/);
  });

  it('reports a failed run with its reason', async () => {
    state.onReview = () => run({ run_id: 'run-f', status: 'failed', error: 'No OpenRouter API key' });
    const res = await call('run_agent_on_pr', { repo: 'Leed131/dev-digest', pr: 3, agent: 'Security Reviewer' });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/failed: No OpenRouter API key/);
    expect(text(res)).toMatch(/Settings/);
  });

  it('returns run_id and a get_findings hint on timeout', async () => {
    state.onReview = () => run({ run_id: 'run-slow' });
    const res = await call('run_agent_on_pr', { repo: 'Leed131/dev-digest', pr: 3, agent: 'Security Reviewer', timeout_seconds: 10 });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toMatchObject({ status: 'running', run_id: 'run-slow' });
    expect((res.structuredContent as { hint: string }).hint).toMatch(/get_findings with run_id "run-slow"/);
  });
});

describe('get_findings', () => {
  beforeEach(() => {
    state.runs.p3 = [run({ run_id: 'run-1', status: 'done' })];
    state.reviews.p3 = [review({ run_id: 'run-1' })];
  });

  it('returns the latest review, skipping dismissed findings', async () => {
    const res = await call('get_findings', { repo: 'Leed131/dev-digest', pr: 3 });
    expect(res.structuredContent).toMatchObject({ run_id: 'run-1', has_critical: true, counts: { CRITICAL: 1, WARNING: 0, SUGGESTION: 1 } });
  });

  it('filters by min_severity but keeps full counts', async () => {
    const res = await call('get_findings', { repo: 'Leed131/dev-digest', pr: 3, min_severity: 'CRITICAL' });
    const v = res.structuredContent as { findings: unknown[]; omitted: number; counts: { SUGGESTION: number } };
    expect(v.findings).toHaveLength(1);
    expect(v.omitted).toBe(1);
    expect(v.counts.SUGGESTION).toBe(1);
  });

  it('points to run_agent_on_pr when the PR was never reviewed', async () => {
    state.reviews.p3 = [];
    const res = await call('get_findings', { repo: 'Leed131/dev-digest', pr: 3 });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/No finished DevDigest review.*\nNext step: Call list_agents, then run_agent_on_pr/);
  });

  it('reports a still-running run_id as pending', async () => {
    state.runs.p3!.unshift(run({ run_id: 'run-2' }));
    const res = await call('get_findings', { repo: 'Leed131/dev-digest', pr: 3, run_id: 'run-2' });
    expect(res.structuredContent).toMatchObject({ status: 'running', run_id: 'run-2', findings: [] });
  });

  it('rejects a run_id from another PR with a next step', async () => {
    const res = await call('get_findings', { repo: 'Leed131/dev-digest', pr: 3, run_id: 'other' });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/Omit run_id/);
  });
});

describe('get_conventions', () => {
  it('hints when conventions were never extracted', async () => {
    const res = await call('get_conventions', { repo: 'Leed131/dev-digest' });
    expect(res.structuredContent).toMatchObject({ conventions: [], last_scan_at: null });
    expect((res.structuredContent as { hint: string }).hint).toMatch(/Extract conventions/);
  });

  it('returns accepted rules with file:line evidence, never rejected ones', async () => {
    state.conventions.r1 = {
      last_scan_at: '2026-11-28T10:00:00.000Z',
      conventions: [
        { id: 'c1', rule: 'Imports use .js suffix', category: 'imports', evidence_path: 'server/src/app.ts', evidence_line: 4, confidence: 0.9, status: 'accepted' },
        { id: 'c2', rule: 'Pending rule', category: 'api', evidence_path: 'x.ts', evidence_line: null, confidence: 0.5, status: 'pending' },
        { id: 'c3', rule: 'Rejected rule', category: 'api', evidence_path: 'y.ts', evidence_line: 1, confidence: 0.5, status: 'rejected' },
      ],
    };
    const accepted = await call('get_conventions', { repo: 'dev-digest' });
    expect(accepted.structuredContent).toEqual({
      repo: 'Leed131/dev-digest',
      last_scan_at: '2026-11-28T10:00:00.000Z',
      conventions: [{ rule: 'Imports use .js suffix', category: 'imports', evidence: 'server/src/app.ts:4', status: 'accepted' }],
    });
    const all = await call('get_conventions', { repo: 'Leed131/dev-digest', status: 'all' });
    expect((all.structuredContent as { conventions: unknown[] }).conventions).toHaveLength(2);
  });
});

describe('get_blast_radius', () => {
  const callers = Array.from({ length: 12 }, (_, i) => ({ name: `fn${i}`, file: `src/c${i}.ts`, line: i + 1 }));

  it('returns a compact blast map', async () => {
    state.blast.p3 = {
      changed_symbols: [
        { name: 'loadConfig', file: 'src/config.ts', kind: 'function' },
        { name: 'idle', file: 'src/idle.ts', kind: 'function' },
      ],
      downstream: [{ symbol: 'loadConfig', callers, endpoints_affected: ['GET /health'], crons_affected: ['@daily'] }],
      summary: '2 changed symbol(s), 12 caller(s) in 12 file(s), 1 endpoint(s), 1 cron(s)',
      degraded: false,
      impacted_endpoints: ['GET /health'],
      limits: { max_callers_per_symbol: 20 },
    };
    const res = await call('get_blast_radius', { repo: 'Leed131/dev-digest', pr: 3 });
    expect(res.isError).toBeFalsy();
    const out = res.structuredContent as {
      downstream: { callers: string[]; callers_total: number; endpoints: string[]; crons: string[] }[];
    };
    expect(res.structuredContent).toMatchObject({
      repo: 'Leed131/dev-digest',
      pr: 3,
      degraded: false,
      changed_symbols: ['loadConfig (src/config.ts)', 'idle (src/idle.ts)'],
    });
    expect(res.structuredContent).not.toHaveProperty('hint');
    expect(out.downstream[0]!.callers).toHaveLength(10);
    expect(out.downstream[0]!.callers[0]).toBe('src/c0.ts:1 fn0');
    expect(out.downstream[0]!.callers_total).toBe(12);
    expect(out.downstream[0]!.endpoints).toEqual(['GET /health']);
    expect(out.downstream[0]!.crons).toEqual(['@daily']);
    expect(state.calls).toContain('GET /pulls/p3/blast');
  });

  it('adds a hint and unattributed endpoints when the index is degraded', async () => {
    state.blast.p3 = {
      changed_symbols: [{ name: 'a', file: 'src/a.ts', kind: 'function' }],
      downstream: [{ symbol: 'a', callers: callers.slice(0, 1), endpoints_affected: [], crons_affected: [] }],
      summary: 's (degraded: no_data)',
      degraded: true,
      reason: 'no_data',
      impacted_endpoints: ['POST /x'],
    };
    const res = await call('get_blast_radius', { repo: 'Leed131/dev-digest', pr: 3 });
    expect(res.structuredContent).toMatchObject({
      degraded: true,
      reason: 'no_data',
      unattributed_endpoints: ['POST /x'],
    });
    expect((res.structuredContent as { hint: string }).hint).toMatch(/degraded \(no_data\).*resync/);
  });

  it('turns an API 404 into an error with a next step', async () => {
    const res = await call('get_blast_radius', { repo: 'Leed131/dev-digest', pr: 3 });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/Pull request not found[\s\S]*Next step[\s\S]*gh pr list/);
  });

  it('still fails via resolvePull for an unknown PR number', async () => {
    const bad = await call('get_blast_radius', { repo: 'Leed131/dev-digest', pr: 42 });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toMatch(/PR #42 is not known/);
    expect(state.calls.some((c) => c.endsWith('/blast'))).toBe(false);
  });
});

describe('errors and limits', () => {
  it('tells how to start DevDigest when the API is down', async () => {
    state.down = true;
    const res = await call('list_agents');
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/not reachable at http:\/\/localhost:3001[\s\S]*scripts\/dev\.sh/);
  });

  it('rejects invalid arguments through the input schema', async () => {
    const res = await call('get_findings', { repo: 'Leed131/dev-digest', pr: -1 });
    expect(res.isError).toBe(true);
  });

  it('refuses a non-localhost API by default', () => {
    expect(() => normalizeBaseUrl('http://evil.example.com:3001')).toThrow(/localhost/);
    expect(normalizeBaseUrl('http://127.0.0.1:3001/')).toBe('http://127.0.0.1:3001');
    expect(normalizeBaseUrl('https://api.example.com', true)).toBe('https://api.example.com');
  });
});
