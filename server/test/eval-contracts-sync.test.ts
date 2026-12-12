/**
 * L06 — the Eval Pipeline Zod contracts are vendored twice (server + client).
 * They must be identical; only the ESM `.js` import suffix may differ.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (p: string) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const normalize = (s: string) => s.replace(/(from '\.\/[^']+)\.js'/g, "$1'");

describe('eval contracts: server and client copies', () => {
  it('eval-pipeline.ts is identical in both vendored copies', () => {
    const server = read('../src/vendor/shared/contracts/eval-pipeline.ts');
    const client = read('../../client/src/vendor/shared/contracts/eval-pipeline.ts');
    expect(normalize(client)).toBe(normalize(server));
  });

  it('both barrels export the eval-pipeline contracts', () => {
    expect(read('../src/vendor/shared/index.ts')).toMatch(/contracts\/eval-pipeline\.js/);
    expect(read('../../client/src/vendor/shared/index.ts')).toMatch(/contracts\/eval-pipeline['.]/);
  });

  it('the spec exists', () => {
    expect(read('../../specs/eval-pipeline.md')).toMatch(/Scoring limitations/);
  });
});
