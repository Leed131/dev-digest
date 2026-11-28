import { describe, it, expect } from 'vitest';
import { failedCheckMessage, rowsToSettings } from '../src/modules/settings/helpers.js';
import { toWorkspaceRepoSummary } from '../src/modules/workspace/service.js';

describe('settings helpers', () => {
  it('failedCheckMessage redacts every occurrence of the candidate key', () => {
    expect(failedCheckMessage('401 bad key sk-x (sk-x)', 'sk-x')).toBe(
      '401 bad key [redacted] ([redacted]) — key not saved',
    );
  });

  it('failedCheckMessage passes the raw message through when no key was sent', () => {
    expect(failedCheckMessage('no key configured', undefined)).toBe('no key configured');
    expect(failedCheckMessage('no key configured', '')).toBe('no key configured');
  });

  it('rowsToSettings collapses key/value rows', () => {
    expect(rowsToSettings([{ key: 'a', value: 1 }, { key: 'b', value: { c: true } }])).toEqual({
      a: 1,
      b: { c: true },
    });
  });
});

describe('workspace overview mapping', () => {
  it('maps a repo row to the snake_case summary', () => {
    const at = new Date('2026-06-01T00:00:00Z');
    expect(
      toWorkspaceRepoSummary({ id: 'r', fullName: 'a/b', clonePath: '/c', lastPolledAt: at } as never),
    ).toEqual({ id: 'r', full_name: 'a/b', clone_path: '/c', last_polled_at: at.toISOString(), cloned: true });
    expect(
      toWorkspaceRepoSummary({ id: 'r', fullName: 'a/b', clonePath: null, lastPolledAt: null } as never),
    ).toMatchObject({ cloned: false, last_polled_at: null });
  });
});
