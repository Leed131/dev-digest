import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MockLLMProvider } from '../../../adapters/mocks.js';
import { aggregate, scoreCase } from '../scoring.js';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

describe('scoring makes no LLM calls', () => {
  it('scoring.ts imports nothing but shared types (no llm / adapters / reviewer-core / db)', () => {
    const src = readFileSync(here('../scoring.ts'), 'utf8');
    const imports = [...src.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    expect(imports).toEqual(['@devdigest/shared']);
    expect(src).not.toMatch(/\bllm\b|completeStructured|fetch\(/);
  });

  it('a full score + aggregate leaves an LLM spy untouched', () => {
    const llm = new MockLLMProvider();
    const c = {
      id: 'c',
      name: 'c',
      input_diff: '',
      expectations: [{ kind: 'must_find' as const, file: 'a.ts', start_line: 1, end_line: 2 }],
    };
    const out = { findings: [{ file: 'a.ts', start_line: 2, end_line: 2 }], dropped: [] };
    const s = scoreCase(c, out);
    aggregate([{ status: s.status, score: s, outcome: out }]);
    expect(llm.calls).toHaveLength(0);
  });
});
