import type { Skill, SkillSource, SkillType } from '@devdigest/shared';
import type { SkillRow } from '../../db/rows.js';

/** Pure helpers for the skills module (row ⇄ DTO, prompt block). */

export function toSkillDto(row: SkillRow, agentsCount?: number): Skill {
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
  };
}

/** Whether a patch changes the body (→ new immutable version). */
export function bodyChanged(row: SkillRow, body: string | undefined): boolean {
  return body !== undefined && body !== row.body;
}
