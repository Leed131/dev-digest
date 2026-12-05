import { describe, it, expect } from 'vitest';
import { loadConfig } from '../src/platform/config.js';
import {
  applyCaps,
  classifyDoc,
  globToRegExp,
  isSafeDocPath,
  matchesAnyGlob,
  orderAndDedupe,
  type RawDoc,
} from '../src/modules/project-context/helpers.js';

const count = (s: string) => Math.ceil(s.length / 4);
const DEFAULT = loadConfig({} as NodeJS.ProcessEnv).contextGlobs;

describe('project-context globs', () => {
  it('default glob matches nested docs and rejects others', () => {
    for (const p of ['specs/a.md', 'server/docs/x/y.md', 'insights/z.md'])
      expect(matchesAnyGlob(p, DEFAULT), p).toBe(true);
    for (const p of ['src/a.md', 'specs/a.txt', 'README.md']) expect(matchesAnyGlob(p, DEFAULT), p).toBe(false);
  });
  it('DEVDIGEST_CONTEXT_GLOBS replaces the default', () => {
    const g = loadConfig({ DEVDIGEST_CONTEXT_GLOBS: 'notes/**/*.md; adr/*.md' } as NodeJS.ProcessEnv).contextGlobs;
    expect(g).toEqual(['notes/**/*.md', 'adr/*.md']);
    expect(matchesAnyGlob('adr/1.md', g)).toBe(true);
    expect(matchesAnyGlob('adr/x/1.md', g)).toBe(false);
    expect(matchesAnyGlob('specs/a.md', g)).toBe(false);
  });
  it('escapes regex metacharacters', () => {
    expect(globToRegExp('a.b/*.md').test('aXb/c.md')).toBe(false);
  });
});

describe('classifyDoc / isSafeDocPath', () => {
  it('derives the type from the first matching directory', () => {
    expect(classifyDoc('specs/a.md')).toBe('specs');
    expect(classifyDoc('server/docs/x.md')).toBe('docs');
    expect(classifyDoc('insights/z.md')).toBe('insights');
    expect(classifyDoc('adr/z.md')).toBe('other');
  });
  it('rejects unsafe paths', () => {
    for (const p of ['../a.md', '/a.md', 'a/../b.md', 'a.txt', 'a b.md', '-x.md', 'a//b.md'])
      expect(isSafeDocPath(p), p).toBe(false);
    expect(isSafeDocPath('docs/a-b_c.md')).toBe(true);
  });
});

describe('orderAndDedupe', () => {
  it('agent docs first, then skills in order, duplicates at first position', () => {
    const out = orderAndDedupe(['a.md', 'b.md'], [
      { skill: { id: '1', name: 'S1' }, paths: ['b.md', 'c.md'] },
      { skill: { id: '2', name: 'S2' }, paths: ['c.md', 'd.md'] },
    ]);
    expect(out.map((d) => d.path)).toEqual(['a.md', 'b.md', 'c.md', 'd.md']);
    expect(out.map((d) => d.source)).toEqual(['agent', 'agent', 'skill', 'skill']);
    expect(out[2]!.skill).toBe('S1');
  });
});

describe('applyCaps', () => {
  const doc = (path: string, chars: number | null): RawDoc => ({
    path,
    source: 'agent',
    skill: null,
    content: chars === null ? null : 'x'.repeat(chars),
  });
  it('keeps small docs, marks unavailable', () => {
    const out = applyCaps([doc('a.md', 400), doc('b.md', null)], count);
    expect(out.map((d) => d.status)).toEqual(['read', 'unavailable']);
    expect(out[0]!.tokens).toBe(100);
  });
  it('truncates a doc over 4000 tokens with a marker', () => {
    const [d] = applyCaps([doc('a.md', 20000)], count);
    expect(d!.status).toBe('truncated');
    expect(d!.tokens).toBeLessThanOrEqual(4000);
    expect(d!.content).toContain('truncated');
  });
  it('truncates the doc crossing 12000 and omits later ones', () => {
    const out = applyCaps(
      [doc('a.md', 15000), doc('b.md', 15000), doc('c.md', 15000), doc('d.md', 4000), doc('e.md', 400)],
      count,
    );
    expect(out.map((d) => d.status)).toEqual(['read', 'read', 'read', 'truncated', 'omitted']);
    expect(out.reduce((n, d) => n + d.tokens, 0)).toBeLessThanOrEqual(12000);
  });
  it('truncates the crossing doc to what is left', () => {
    const out = applyCaps([doc('a.md', 16000), doc('b.md', 16000), doc('c.md', 16000)], count, {
      perDoc: 4000,
      total: 10000,
    });
    expect(out[2]!.status).toBe('truncated');
    expect(out[2]!.tokens).toBeLessThanOrEqual(2000);
  });
});
