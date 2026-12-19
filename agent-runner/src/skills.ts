import { readFileSync } from 'node:fs';
import path from 'node:path';
import { RunnerError } from './errors.js';

/**
 * Loads the checked-in `.devdigest/skills/<slug>.md` bodies referenced by the
 * manifest's `skills` slugs, in order. These are RESOLVED skill bodies (not
 * slugs) — `reviewPullRequest` (reviewer-core) takes strings, exactly like the
 * studio resolves slugs to DB rows before calling the same engine (AC-36
 * parity: both callers hand the engine already-resolved bodies).
 */
const SKILL_SLUG = /^[a-z0-9][a-z0-9-]*$/;

export function loadSkillBodies(
  devdigestDir: string,
  slugs: readonly string[],
  readFile: typeof readFileSync = readFileSync,
): string[] {
  const skillsDir = path.resolve(devdigestDir, 'skills');
  return slugs.map((slug) => {
    // Slugs come from the (untrusted) manifest: allow only plain slugs and make
    // sure the resolved path cannot escape `skills/` (no `../`, no absolute paths).
    if (!SKILL_SLUG.test(slug)) {
      throw new RunnerError(`Invalid skill slug ${JSON.stringify(slug)} — expected ${SKILL_SLUG}`);
    }
    const skillPath = path.resolve(skillsDir, `${slug}.md`);
    if (path.dirname(skillPath) !== skillsDir) {
      throw new RunnerError(`Skill slug ${JSON.stringify(slug)} resolves outside ${skillsDir}`);
    }
    try {
      return readFile(skillPath, 'utf8') as unknown as string;
    } catch (err) {
      throw new RunnerError(
        `Skill file for slug '${slug}' not found at ${skillPath}: ${(err as Error).message}`,
      );
    }
  });
}
