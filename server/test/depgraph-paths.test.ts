import { describe, it, expect } from 'vitest';
import { toPosix } from '../src/adapters/depgraph/index.js';

describe('depgraph path normalisation', () => {
  it('turns Windows-style relative paths into the forward-slash form the index stores', () => {
    expect(toPosix('server\\src\\modules\\_shared\\context.ts', '\\')).toBe(
      'server/src/modules/_shared/context.ts',
    );
  });

  it('leaves POSIX paths untouched', () => {
    expect(toPosix('client/src/app/page.tsx', '/')).toBe('client/src/app/page.tsx');
  });
});
