import { describe, it, expect } from 'vitest';
import { prMeta, taskLine } from '../src/modules/reviews/helpers.js';

/**
 * Unit coverage for the review task-line. The key invariant: our trusted
 * instruction always tells the model to review the whole diff and never
 * withhold a security/correctness finding — no matter what the PR text claims.
 */

describe('taskLine', () => {
  const pull = { number: 3, title: 'test: vulnerable fixture', author: 'burnjohn' } as never;

  it('names the PR number but keeps author-controlled title/author out (they are untrusted)', () => {
    const line = taskLine(pull);
    expect(line).toContain('#3');
    expect(line).not.toContain('test: vulnerable fixture');
    expect(line).not.toContain('burnjohn');
  });

  it('prMeta passes title/author to the engine as untrusted parts, omitting empty ones', () => {
    expect(prMeta(pull)).toEqual({ prTitle: 'test: vulnerable fixture', prAuthor: 'burnjohn' });
    expect(prMeta({ title: '', author: 'x' } as never)).toEqual({ prAuthor: 'x' });
  });

  it('keeps the non-negotiable "never withhold security" rule', () => {
    const line = taskLine(pull);
    expect(line).toMatch(/never .*withhold .*(or downgrade )?.*security/i);
    expect(line).toMatch(/review the entire diff/i);
  });
});
