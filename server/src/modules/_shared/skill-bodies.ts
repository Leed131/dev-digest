/**
 * Resolve the prompt bodies of an agent's linked skills, in the user's order.
 * Shared by PR review runs and eval runs so both prompt the model the same way.
 * Skills from untrusted external sources (URL / community) are
 * delimiter-wrapped so their body cannot act as injected instructions.
 */
export interface LinkedSkillLike {
  skill: { enabled: boolean; source: string; body: string };
}

const UNTRUSTED_SKILL_SOURCES = ['imported_url', 'community'];

export function resolveSkillBodies(linked: LinkedSkillLike[]): string[] {
  return linked
    .filter((s) => s.skill.enabled)
    .map((s) => {
      if (UNTRUSTED_SKILL_SOURCES.includes(s.skill.source)) {
        return `<untrusted source="skill:${s.skill.source}">\n${s.skill.body.replaceAll("</untrusted>", "<\\/untrusted>")}\n</untrusted>`;
      }
      return s.skill.body;
    });
}
