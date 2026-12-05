import { describe, it, expect, vi } from 'vitest';
import { ExternalServiceError, NotFoundError, ValidationError } from '../src/platform/errors.js';

const featureCalls: string[] = [];
let featureModel = { provider: 'openai', model: 'gpt-4.1' };
vi.mock('../src/modules/settings/feature-models.js', () => ({
  resolveFeatureModel: async (_c: unknown, _w: string, id: string) => {
    featureCalls.push(id);
    return featureModel;
  },
}));

const { BriefService } = await import('../src/modules/brief/service.js');

const GOOD = {
  summary: 'Adds a cache to the loader.',
  risks: [
    { kind: 'performance', title: 'Cold start', explanation: 'x', severity: 'medium', file_refs: [{ file: './src/a.ts', start_line: 3, end_line: null }, { file: 'ghost.ts', start_line: null, end_line: null }] },
    { kind: 'security', title: 'Ghost only', explanation: 'x', severity: 'high', file_refs: [{ file: 'ghost.ts', start_line: null, end_line: null }] },
  ],
  review_focus: [{ file: 'src/a.ts', line: 7, reason: 'entry' }],
};

interface StubOpts {
  fixture?: unknown;
  costUsd?: number | null;
  failTimes?: number;
  onCall?: () => void;
}

function build(opts: StubOpts = {}) {
  const calls: Record<string, unknown>[] = [];
  let failures = opts.failTimes ?? 0;
  const llm = {
    id: 'openai' as const,
    async completeStructured(req: { schema: { safeParse(v: unknown): { success: boolean } } } & Record<string, unknown>) {
      calls.push(req);
      opts.onCall?.();
      await new Promise((r) => setTimeout(r, 5));
      if (failures-- > 0) throw new Error('503 upstream unavailable');
      const fixture = opts.fixture ?? GOOD;
      if (!req.schema.safeParse(fixture).success) throw new Error('structured output failed schema validation');
      return { data: fixture, model: 'gpt-4.1', tokensIn: 321, tokensOut: 45, costUsd: opts.costUsd === undefined ? 0.002 : opts.costUsd, raw: '', attempts: 1 };
    },
  };
  const detect = vi.fn();
  const getDetail = vi.fn(async () => ({ files: [] as { path: string; additions: number; deletions: number }[] }));
  const state = { files: [{ path: 'src/a.ts', additions: 2, deletions: 1 }] as { path: string; additions: number; deletions: number }[] };
  const container = {
    db: {},
    tokenizer: { count: (s: string) => Math.ceil(s.length / 4) },
    llm: async () => llm,
    intent: { get: async () => null, detect },
    smartDiff: { get: async () => ({ groups: state.files.length ? [{ role: 'core', files: state.files.map((f) => ({ ...f, finding_lines: [] })) }] : [], split_suggestion: { too_big: false, total_lines: 0, proposed_splits: [] } }) },
    blast: { get: async () => ({ changed_symbols: [], downstream: [], summary: 'none', degraded: true, reason: 'index_failed' }) },
    pulls: { getDetail },
    projectContext: { docSourcesForAgents: async () => ({ agentPaths: [], skills: [] }), resolveForRun: async () => ({ docs: [], omitted: [], trace: [] }) },
  };
  const lines: string[] = [];
  const log = { info: (a: unknown, m?: string) => void lines.push(typeof a === 'string' ? a : (m ?? '')), warn: () => undefined };
  const svc = new BriefService(container as never, log);
  const stored: unknown[] = [];
  const pull = { id: 'pr1', repoId: 'r1', title: 'Add cache', body: 'Body', base: 'main', headSha: 'h1' };
  (svc as unknown as { repo: unknown }).repo = {
    getPull: async (_w: string, id: string) => (id === 'missing' ? undefined : pull),
    getRepo: async () => ({ id: 'r1', owner: 'acme', name: 'app', fullName: 'acme/app', defaultBranch: 'main' }),
    getJson: async () => stored[stored.length - 1],
    upsert: async (_w: string, _p: string, json: unknown) => void stored.push(json),
    latestDoneRunAgentIds: async () => [],
    enabledAgentIds: async () => [],
  };
  const structured = () => calls;
  return { svc, container, calls: structured, lines, stored, detect, getDetail, state, pull };
}

describe('BriefService (no DB)', () => {
  it('AC-3/14/21: one structured call, no retries, bounded, with the risk_brief model; intent.detect never runs', async () => {
    featureCalls.length = 0;
    featureModel = { provider: 'openai', model: 'custom-model' };
    const { svc, calls, detect } = build();
    const rec = await svc.generate('w', 'pr1');
    expect(calls()).toHaveLength(1);
    expect(calls()[0]).toMatchObject({ model: 'custom-model', maxRetries: 0, transportRetries: 0, maxTokens: 1500, timeoutMs: 60_000 });
    expect(featureCalls).toEqual(['risk_brief']);
    expect(detect).not.toHaveBeenCalled();
    expect(rec).toMatchObject({ pr_id: 'pr1', stale: false, head_sha: 'h1', provider: 'openai' });
    featureModel = { provider: 'openai', model: 'gpt-4.1' };
  });

  it('AC-7/27/28: refs are grounded, the missing list is stored, the brief is saved', async () => {
    const { svc, stored } = build();
    const rec = await svc.generate('w', 'pr1');
    expect(rec.risks).toHaveLength(1);
    expect(rec.risks[0]!.file_refs).toEqual([{ file: 'src/a.ts', start_line: 3 }]);
    expect(rec.review_focus).toEqual([{ file: 'src/a.ts', line: 7, reason: 'entry' }]);
    expect(rec.missing).toEqual([
      { item: 'intent', reason: 'not_detected' },
      { item: 'blast', reason: 'index_failed' },
      { item: 'specs', reason: 'none_attached' },
    ]);
    expect(rec.blast).toBeNull();
    expect(stored).toHaveLength(1);
  });

  it('a failing stored-intent lookup is recorded as unavailable, not not_detected', async () => {
    const { svc, container } = build();
    (container.intent as { get: () => Promise<unknown> }).get = async () => {
      throw new Error('db down');
    };
    const rec = await svc.generate('w', 'pr1');
    expect(rec.missing).toContainEqual({ item: 'intent', reason: 'unavailable' });
  });

  it('AC-15: one ops line with metadata only; cost_usd=unknown when the price is unknown', async () => {
    const { svc, lines } = build({ costUsd: null });
    await svc.generate('w', 'pr1');
    const ours = lines.filter((l) => l.startsWith('pr_brief.generate'));
    expect(ours).toHaveLength(1);
    expect(ours[0]).toMatch(/^pr_brief\.generate pr=pr1 status=ok llm_calls=1 tokens_in=321 tokens_out=45 cost_usd=unknown input_tokens=\d+ trimmed=none dropped_refs=2 model=gpt-4\.1$/);
    expect(ours[0]).not.toContain('Adds a cache');
  });

  it('AC-19: invalid output stores nothing, leaves the previous brief unchanged and is a 502 with a reason', async () => {
    const ok = build();
    await ok.svc.generate('w', 'pr1');
    const before = JSON.stringify(ok.stored[0]);
    // Same service, same repo double, now a bad model answer.
    const bad = build({ fixture: { nope: 1 } });
    (bad.svc as unknown as { repo: { upsert: unknown; getJson: unknown } }).repo.getJson = async () => ok.stored[0];
    (bad.svc as unknown as { repo: { upsert: unknown } }).repo.upsert = async (_w: string, _p: string, j: unknown) => void ok.stored.push(j);
    const err = await bad.svc.generate('w', 'pr1').catch((e) => e);
    expect(err).toBeInstanceOf(ExternalServiceError);
    expect(err.details).toMatchObject({ reason: 'llm_invalid_output' });
    expect(ok.stored).toHaveLength(1);
    expect(JSON.stringify(ok.stored[0])).toBe(before);
    expect(bad.lines.find((l) => l.startsWith('pr_brief.generate'))).toContain('status=failed reason=llm_invalid_output');
    expect(bad.calls()).toHaveLength(1);
  });

  it('AC-19: a blank summary is invalid output', async () => {
    const { svc, stored } = build({ fixture: { ...GOOD, summary: '  ' } });
    await expect(svc.generate('w', 'pr1')).rejects.toBeInstanceOf(ExternalServiceError);
    expect(stored).toHaveLength(0);
  });

  it('AC-25: two parallel generates make one call', async () => {
    const { svc, calls } = build();
    const [a, b] = await Promise.all([svc.generate('w', 'pr1'), svc.generate('w', 'pr1')]);
    expect(a.generated_at).toBe(b.generated_at);
    expect(calls()).toHaveLength(1);
  });

  it('AC-25: after a failed in-flight generation the next request runs again', async () => {
    const { svc, calls } = build({ failTimes: 1 });
    const results = await Promise.allSettled([svc.generate('w', 'pr1'), svc.generate('w', 'pr1')]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(calls()).toHaveLength(1);
    const rec = await svc.generate('w', 'pr1');
    expect(rec.pr_id).toBe('pr1');
    expect(calls()).toHaveLength(2);
  });

  it('AC-22: the head read at the start is the head stored, even if the PR moves meanwhile', async () => {
    const h: ReturnType<typeof build> = build({ onCall: () => void (h.pull.headSha = 'h2') });
    const rec = await h.svc.generate('w', 'pr1');
    expect(rec.head_sha).toBe('h1');
    expect(await h.svc.get('w', 'pr1')).toMatchObject({ head_sha: 'h1', stale: true });
  });

  it('AC-40: no files after the GitHub fallback is a 422 with zero LLM calls; files from the fallback are used', async () => {
    const empty = build();
    empty.state.files = [];
    const err = await empty.svc.generate('w', 'pr1').catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.details).toEqual({ reason: 'no_changed_files' });
    expect(empty.calls()).toHaveLength(0);
    expect(empty.getDetail).toHaveBeenCalledTimes(1);

    const fallback = build();
    fallback.state.files = [];
    fallback.getDetail.mockResolvedValueOnce({ files: [{ path: 'src/a.ts', additions: 1, deletions: 0 }] });
    const rec = await fallback.svc.generate('w', 'pr1');
    expect(rec.risks).toHaveLength(1);
    expect(fallback.calls()).toHaveLength(1);
  });

  it('AC-40: unknown PR is NotFound for get and generate, with zero calls', async () => {
    const { svc, calls } = build();
    await expect(svc.get('w', 'missing')).rejects.toBeInstanceOf(NotFoundError);
    await expect(svc.generate('w', 'missing')).rejects.toBeInstanceOf(NotFoundError);
    expect(calls()).toHaveLength(0);
  });

  it('AC-2: get without a stored brief is null and never calls the model; invalid stored json is "no brief"', async () => {
    const { svc, calls, stored } = build();
    expect(await svc.get('w', 'pr1')).toBeNull();
    stored.push({ junk: true });
    expect(await svc.get('w', 'pr1')).toBeNull();
    expect(calls()).toHaveLength(0);
  });
});
