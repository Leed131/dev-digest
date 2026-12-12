import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { aggregate, scoreCase } from '../scoring.js';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

describe('scoring makes no LLM calls', () => {
  it('scoring.ts imports nothing but shared types (no llm / adapters / reviewer-core / db)', () => {
    const src = readFileSync(here('../scoring.ts'), 'utf8');
    const imports = [...src.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    expect(imports).toEqual(['@devdigest/shared']);
    expect(src).not.toMatch(/\bllm\b|completeStructured|fetch\(/);
  });

  afterEach(() => vi.restoreAllMocks());

  it('a full score + aggregate makes no network request (every LLM provider goes through fetch)', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network used'));
    const c = {
      id: 'c',
      name: 'c',
      input_diff: '',
      expectations: [{ kind: 'must_find' as const, file: 'a.ts', start_line: 1, end_line: 2 }],
    };
    const out = { findings: [{ file: 'a.ts', start_line: 2, end_line: 2 }], dropped: [] };
    const s = scoreCase(c, out);
    aggregate([{ status: s.status, score: s, outcome: out }]);
    expect(s.status).toBe('passed');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
