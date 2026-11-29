import type { Skill, SkillSource, SkillType, SkillVersion } from '@devdigest/shared';
import type { SkillRow } from '../../db/rows.js';

/** Pure helpers for the skills module (row → DTO, version rule). */

/** Usage of one skill across the workspace's completed review runs. */
export interface SkillUsage {
  pullFreq: number;
  acceptRate: number;
}

export function toSkillDto(row: SkillRow, agentsCount?: number, usage?: SkillUsage): Skill {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    type: row.type as SkillType,
    source: row.source as SkillSource,
    body: row.body,
    enabled: row.enabled,
    version: row.version,
    evidence_files: row.evidenceFiles ?? null,
    agents_count: agentsCount ?? 0,
    pull_freq: usage?.pullFreq ?? 0,
    accept_rate: usage?.acceptRate ?? 0,
  };
}

/** Whether a patch changes the body (→ new immutable version). */
export function bodyChanged(row: SkillRow, body: string | undefined): boolean {
  return body !== undefined && body !== row.body;
}

/** Safe ratio: 0 when there is nothing to divide by. */
export function ratio(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

/**
 * File name for an imported URL's preview: the last path segment; a URL with
 * no .md/.zip/.txt name is read as markdown (raw gists often have none).
 */
export function fileNameFromUrl(url: string): string {
  const last = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() ?? '');
  if (/\.(md|markdown|txt|zip)$/i.test(last)) return last;
  return `${last || 'skill'}.md`;
}

/**
 * Version list DTO, newest first. A skill whose current body has no snapshot
 * row (created before snapshots existed) still shows its current version.
 */
export function toVersionList(
  row: SkillRow,
  versions: { version: number; body: string; createdAt: Date | null }[],
): SkillVersion[] {
  const list = versions.map((v) => ({
    version: v.version,
    body: v.body,
    created_at: v.createdAt?.toISOString() ?? null,
    current: v.version === row.version,
  }));
  if (!list.some((v) => v.current)) {
    list.unshift({ version: row.version, body: row.body, created_at: null, current: true });
  }
  return list.sort((a, b) => b.version - a.version);
}
