/**
 * Project Context Folder — AC-named tests derived from
 * specs/001-project-context-folder/spec.md (EARS), covering the gaps the
 * implementer's own tests leave: caps at their exact boundaries, trace status
 * per document, de-duplication inside one source, and per-repo path resolution.
 */
import { describe, it, expect } from 'vitest';
import type { Container } from '../src/platform/container.js';
import { ProjectContextService } from '../src/modules/project-context/service.js';
import { MockGitClient } from '../src/adapters/mocks.js';
import { loadConfig } from '../src/platform/config.js';
import {
  applyCaps,
  classifyDoc,
  docFolder,
  matchesAnyGlob,
  orderAndDedupe,
  type RawDoc,
} from '../src/modules/project-context/helpers.js';

const count = (s: string) => Math.ceil(s.length / 4);
const DEFAULT = loadConfig({} as NodeJS.ProcessEnv).contextGlobs;
const raw = (path: string, tokens: number | null): RawDoc => ({
  path,
  source: 'agent',
  skill: null,
  content: tokens === null ? null : 'x'.repeat(tokens * 4),
});

describe('AC-1/AC-2/AC-3 listing rules', () => {
  it('AC-1: the default search matches .md under specs/docs/insights at any depth, and nothing else', () => {
    for (const p of ['specs/a.md', 'a/b/specs/c/d.md', 'docs/x.md', 'server/docs/deep/er/y.md', 'insights/z.md'])
      expect(matchesAnyGlob(p, DEFAULT), p).toBe(true);
    for (const p of ['README.md', 'src/a.md', 'docs/a.txt', 'docs/a.mdx', 'mydocs/a.md'])
      expect(matchesAnyGlob(p, DEFAULT), p).toBe(false);
  });

  it('AC-2: a configured glob list replaces the default entirely', () => {
    const g = loadConfig({ DEVDIGEST_CONTEXT_GLOBS: 'handbook/**/*.md' } as NodeJS.ProcessEnv).contextGlobs;
    expect(matchesAnyGlob('handbook/a/b.md', g)).toBe(true);
    expect(matchesAnyGlob('docs/a.md', g)).toBe(false);
  });

  it('AC-3: each document is classified (specs, docs, insights) and has a folder', () => {
    expect(classifyDoc('specs/001/spec.md')).toBe('specs');
    expect(classifyDoc('client/docs/a.md')).toBe('docs');
    expect(classifyDoc('server/insights/a.md')).toBe('insights');
    expect(docFolder('server/docs/a/b.md')).toBe('server/docs/a');
  });
});

describe('AC-10/AC-25 order and de-duplication', () => {
  it('AC-10: agent documents first in attachment order, then skill documents in skill order then attachment order', () => {
    const out = orderAndDedupe(['z.md', 'a.md'], [
      { skill: { id: 's1', name: 'S1' }, paths: ['m.md', 'b.md'] },
      { skill: { id: 's2', name: 'S2' }, paths: ['c.md'] },
    ]);
    expect(out.map((d) => d.path)).toEqual(['z.md', 'a.md', 'm.md', 'b.md', 'c.md']);
  });

  it('AC-25: a document attached twice to the agent alone is injected once', () => {
    const out = orderAndDedupe(['a.md', 'b.md', 'a.md'], []);
    expect(out.map((d) => d.path)).toEqual(['a.md', 'b.md']);
  });

  it('AC-25: a document in two skills and the agent is injected once, at its agent position', () => {
    const out = orderAndDedupe(['b.md'], [
      { skill: { id: 's1', name: 'S1' }, paths: ['a.md', 'b.md'] },
      { skill: { id: 's2', name: 'S2' }, paths: ['a.md'] },
    ]);
    expect(out.map((d) => [d.path, d.source])).toEqual([
      ['b.md', 'agent'],
      ['a.md', 'skill'],
    ]);
    expect(out[1]!.skill).toBe('S1');
  });
});

describe('AC-17/AC-18 per-document cap', () => {
  it('AC-17: a document of exactly 4000 tokens is kept whole, without a marker', () => {
    const [d] = applyCaps([raw('a.md', 4000)], count);
    expect(d!.status).toBe('read');
    expect(d!.content).toBe('x'.repeat(16000));
    expect(d!.content).not.toMatch(/truncated/i);
  });

  it('AC-17: a 5000-token document is cut to at most 4000 tokens and ends with a visible truncation marker', () => {
    const [d] = applyCaps([raw('a.md', 5000)], count);
    expect(count(d!.content)).toBeLessThanOrEqual(4000);
    expect(d!.tokens).toBeGreaterThan(3900); // truncated to the cap, not to a stub
    expect(d!.content.startsWith('xxxx')).toBe(true);
    expect(d!.content).toMatch(/truncated/i);
  });

  it('AC-18: truncation is recorded per document; untouched documents stay `read`', () => {
    const out = applyCaps([raw('small.md', 10), raw('big.md', 5000)], count);
    expect(out.map((d) => [d.path, d.status])).toEqual([
      ['small.md', 'read'],
      ['big.md', 'truncated'],
    ]);
  });

  it('AC-18: an unreadable document is recorded as `unavailable` with no text and 0 tokens', () => {
    const [d] = applyCaps([raw('gone.md', null)], count);
    expect(d).toMatchObject({ status: 'unavailable', tokens: 0, content: '' });
  });
});

describe('AC-26 total cap', () => {
  it('AC-26: documents summing to exactly 12000 tokens are all kept', () => {
    const out = applyCaps([raw('a.md', 4000), raw('b.md', 4000), raw('c.md', 4000)], count);
    expect(out.map((d) => d.status)).toEqual(['read', 'read', 'read']);
  });

  it('AC-26: the document crossing 12000 is truncated (marker) and every later one is omitted', () => {
    const out = applyCaps(
      [raw('a.md', 4000), raw('b.md', 4000), raw('c.md', 3000), raw('d.md', 2000), raw('e.md', 100), raw('f.md', 100)],
      count,
    );
    expect(out.map((d) => d.status)).toEqual(['read', 'read', 'read', 'truncated', 'omitted', 'omitted']);
    expect(out[3]!.content).toMatch(/truncated/i);
    expect(out[4]!.content).toBe('');
    expect(out.reduce((n, d) => n + d.tokens, 0)).toBeLessThanOrEqual(12000);
  });

  it('AC-26: an unavailable document does not consume the total cap', () => {
    const out = applyCaps(
      [raw('gone.md', null), raw('a.md', 4000), raw('b.md', 4000), raw('c.md', 4000)],
      count,
    );
    expect(out.map((d) => d.status)).toEqual(['unavailable', 'read', 'read', 'read']);
  });
});

/** Git stub whose files depend on the repository being read (AC-20). */
class PerRepoGit extends MockGitClient {
  readFrom: string[] = [];
  constructor(private byRepo: Record<string, Record<string, string>>) {
    super();
  }
  override async readFileAt(repo: { owner: string; name: string }, _ref: string, path: string): Promise<string> {
    this.readFrom.push(`${repo.owner}/${repo.name}:${path}`);
    return this.byRepo[`${repo.owner}/${repo.name}`]?.[path] ?? '';
  }
}

describe('AC-20/AC-27 per-repository path resolution (resolveForRun)', () => {
  const log = { lines: [] as string[], info(m: string) { this.lines.push(m); } };
  const svc = (git: MockGitClient) =>
    new ProjectContextService({ git, tokenizer: { count }, db: {} } as unknown as Container);
  const agent = { agentPaths: ['docs/invariants.md'], skills: [], baseBranch: 'main', log };

  it('AC-20: the same attached path is read from whichever repository is being reviewed', async () => {
    const git = new PerRepoGit({
      'acme/alpha': { 'docs/invariants.md': 'ALPHA rule' },
      'acme/beta': { 'docs/invariants.md': 'BETA rule' },
    });
    const s = svc(git);
    const a = await s.resolveForRun({ ...agent, repo: { owner: 'acme', name: 'alpha' } });
    const b = await s.resolveForRun({ ...agent, repo: { owner: 'acme', name: 'beta' } });
    expect(a.docs).toEqual([{ path: 'docs/invariants.md', content: 'ALPHA rule' }]);
    expect(b.docs).toEqual([{ path: 'docs/invariants.md', content: 'BETA rule' }]);
    expect(git.readFrom).toEqual(['acme/alpha:docs/invariants.md', 'acme/beta:docs/invariants.md']);
  });

  it('AC-20/AC-27: a path that exists only in another repository is unavailable here, and the run input still resolves', async () => {
    const git = new PerRepoGit({ 'acme/alpha': { 'docs/invariants.md': 'ALPHA rule' }, 'acme/beta': {} });
    const out = await svc(git).resolveForRun({ ...agent, repo: { owner: 'acme', name: 'beta' } });
    expect(out.docs).toEqual([]);
    expect(out.trace.map((t) => [t.path, t.status])).toEqual([['docs/invariants.md', 'unavailable']]);
  });

  it('AC-16: an unavailable document produces a Warning line in the Live Log', async () => {
    log.lines.length = 0;
    await svc(new PerRepoGit({})).resolveForRun({ ...agent, repo: { owner: 'acme', name: 'beta' } });
    expect(log.lines.some((l) => l.startsWith('Warning:') && l.includes('docs/invariants.md'))).toBe(true);
  });

  it('AC-14: resolving documents makes no LLM call (the service has no LLM dependency)', async () => {
    const git = new PerRepoGit({ 'acme/alpha': { 'docs/invariants.md': 'x' } });
    // Container without `llm`: any LLM use would throw.
    const out = await svc(git).resolveForRun({ ...agent, repo: { owner: 'acme', name: 'alpha' } });
    expect(out.docs).toHaveLength(1);
  });

  it('AC-17/AC-18: a 5000-token document is truncated and the trace entry says so', async () => {
    const git = new PerRepoGit({ 'acme/alpha': { 'docs/invariants.md': 'y'.repeat(20000) } });
    const out = await svc(git).resolveForRun({ ...agent, repo: { owner: 'acme', name: 'alpha' } });
    expect(out.trace[0]).toMatchObject({ path: 'docs/invariants.md', status: 'truncated' });
    expect(out.trace[0]!.tokens).toBeLessThanOrEqual(4000);
    expect(out.docs[0]!.content).toMatch(/truncated/i);
  });

  it('AC-26: through the service, the document past the total cap is listed in `omitted` and traced as omitted', async () => {
    const big = 'z'.repeat(60000); // each capped to 4000 tokens by the per-doc limit
    const files: Record<string, string> = {};
    const paths = ['a', 'b', 'c', 'd', 'e'].map((n) => `docs/${n}.md`);
    for (const p of paths) files[p] = big;
    const out = await svc(new PerRepoGit({ 'acme/alpha': files })).resolveForRun({
      ...agent,
      agentPaths: paths,
      repo: { owner: 'acme', name: 'alpha' },
    });
    expect(out.trace.map((t) => t.status)).toEqual(['truncated', 'truncated', 'truncated', 'omitted', 'omitted']);
    expect(out.omitted).toEqual(['docs/d.md', 'docs/e.md']);
    expect(out.docs.map((d) => d.path)).toEqual(['docs/a.md', 'docs/b.md', 'docs/c.md']);
  });
});
