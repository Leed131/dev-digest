import { describe, it, expect, vi } from 'vitest';
import { MockLLMProvider } from '../src/adapters/mocks.js';
import { NotFoundError } from '../src/platform/errors.js';
import type { IndexState, OnboardingFacts } from '../src/modules/repo-intel/types.js';

vi.mock('../src/modules/settings/feature-models.js', () => ({
  resolveFeatureModel: async () => ({ provider: 'openrouter', model: 'deepseek/deepseek-v4-flash' }),
}));

const { OnboardingService } = await import('../src/modules/onboarding/service.js');

const index = (over: Partial<IndexState> = {}): IndexState => ({
  repoId: 'r', status: 'full', filesIndexed: 10, filesSkipped: 0, durationMs: 1,
  lastIndexedSha: 'sha-1', indexerVersion: 2, updatedAt: new Date(0), ...over,
});
const baseFacts = (over: Partial<OnboardingFacts> = {}): OnboardingFacts => ({
  index: index(),
  ranked: [{ path: 'src/a.ts', pagerank: 0.5, hotness: 0 }],
  dirEdges: [], endpoints: [],
  tree: [{ path: 'src/a.ts', size: 1 }], treeSha: 'b'.repeat(40), treeError: null,
  readme: 'hello', stack: ['TypeScript'],
  scripts: [{ command: 'pnpm run dev', source: 'package.json' }],
  ...over,
});
const GOOD = {
  architecture: 'Overview of src/a.ts',
  critical_paths: [], run_locally: [{ command: 'pnpm run dev', note: 'go' }],
  reading_path: [{ path: 'src/a.ts', why: 'start' }], first_tasks: [],
};

function build(facts: OnboardingFacts, fixture: unknown = GOOD, opts: { found?: boolean } = {}) {
  const llm = new MockLLMProvider('openrouter', { structuredBySchema: { onboarding_tour: fixture } });
  const container = {
    db: {},
    repoIntel: { getOnboardingFacts: async () => facts, getIndexState: async () => facts.index, getCriticalPaths: async () => [] },
    llm: async () => llm,
    tokenizer: { count: (s: string) => Math.ceil(s.length / 4) },
  };
  const lines: string[] = [];
  const stored: unknown[] = [];
  const svc = new OnboardingService(container as never, { info: (m) => lines.push(m) });
  (svc as unknown as { repo: unknown }).repo = {
    getRepo: async () => (opts.found === false ? undefined : { id: 'r', fullName: 'acme/tour' }),
    getJson: async () => stored[stored.length - 1],
    upsert: async (_w: string, _r: string, json: unknown) => void stored.push(json),
  };
  const calls = () => llm.calls.filter((c) => c.method === 'completeStructured');
  return { svc, lines, calls, stored };
}

describe('OnboardingService (no DB)', () => {
  it('AC-6/AC-30: ready -> one bounded call with the default model', async () => {
    const { svc, calls, lines } = build(baseFacts());
    const tour = await svc.generate('w', 'r');
    expect(tour).toMatchObject({ status: 'ready', model: 'deepseek/deepseek-v4-flash', is_stale: false });
    expect(calls()).toHaveLength(1);
    expect(calls()[0]!.req).toMatchObject({ maxRetries: 0, timeoutMs: 60_000 });
    expect(lines).toEqual([
      'onboarding.generate repo=acme/tour status=ready llm_calls=1 attempts=1 tokens_in=100 tokens_out=50 cost_usd=0.001',
    ]);
  });

  it('AC-19: degraded index -> zero calls', async () => {
    const { svc, calls, lines } = build(baseFacts({ index: index({ status: 'failed' }) }));
    expect(await svc.generate('w', 'r')).toMatchObject({ status: 'skeleton_index_degraded', reason: 'index_failed' });
    expect(calls()).toHaveLength(0);
    expect(lines[0]).toContain('llm_calls=0');
  });

  it('AC-21: invalid output -> skeleton_llm_failed, one call, no retry', async () => {
    const { svc, calls } = build(baseFacts(), { bad: 1 });
    expect(await svc.generate('w', 'r')).toMatchObject({ status: 'skeleton_llm_failed', reason: 'llm_invalid_output' });
    expect(calls()).toHaveLength(1);
  });

  it('AC-26: parallel generations share one call', async () => {
    const { svc, calls } = build(baseFacts());
    const [a, b] = await Promise.all([svc.generate('w', 'r'), svc.generate('w', 'r')]);
    expect(a.generated_at).toBe(b.generated_at);
    expect(calls()).toHaveLength(1);
  });

  it('AC-5: get never calls the LLM; AC-27: unknown repo -> NotFoundError', async () => {
    const { svc, calls } = build(baseFacts());
    await svc.generate('w', 'r');
    const before = calls().length;
    const got = await svc.get('w', 'r');
    expect(got.tour?.status).toBe('ready');
    expect(calls()).toHaveLength(before);
    const other = build(baseFacts(), GOOD, { found: false });
    await expect(other.svc.get('w', 'r')).rejects.toBeInstanceOf(NotFoundError);
    await expect(other.svc.generate('w', 'r')).rejects.toBeInstanceOf(NotFoundError);
  });
});
