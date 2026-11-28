import type { Skill } from "@devdigest/shared";
import type { SkillDraft } from "@/components/skill-form";

export function draftOf(skill: Skill): SkillDraft {
  return { name: skill.name, description: skill.description, type: skill.type, body: skill.body };
}

/** Fields of `draft` that differ from the saved skill (the PUT patch). */
export function diffDraft(skill: Skill, draft: SkillDraft): Partial<SkillDraft> {
  const patch: Partial<SkillDraft> = {};
  (Object.keys(draft) as (keyof SkillDraft)[]).forEach((k) => {
    if (draft[k] !== skill[k]) (patch as Record<string, string>)[k] = draft[k];
  });
  return patch;
}
