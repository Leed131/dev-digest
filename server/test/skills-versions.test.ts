import { describe, it, expect } from 'vitest';
import { toVersionList } from '../src/modules/skills/helpers.js';
import type { SkillRow } from '../src/db/rows.js';

const row = (version: number, body: string) => ({ version, body }) as SkillRow;

describe('toVersionList', () => {
  it('lists snapshots newest first and marks the current one', () => {
    const at = new Date('2026-11-29T10:00:00Z');
    const list = toVersionList(row(2, 'b2'), [
      { version: 1, body: 'b1', createdAt: at },
      { version: 2, body: 'b2', createdAt: at },
    ]);
    expect(list.map((v) => [v.version, v.current])).toEqual([
      [2, true],
      [1, false],
    ]);
    expect(list[0]!.created_at).toBe('2026-11-29T10:00:00.000Z');
  });

  it('shows the current body even when it has no snapshot row', () => {
    const list = toVersionList(row(3, 'live'), [{ version: 1, body: 'b1', createdAt: null }]);
    expect(list[0]).toEqual({ version: 3, body: 'live', created_at: null, current: true });
    expect(list).toHaveLength(2);
  });
});
