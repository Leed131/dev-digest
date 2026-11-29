import type { SmartDiffRole } from '@devdigest/shared';
import { FALLBACK_ROLE, ROLE_PATTERNS } from './constants.js';

/** Pure path → role classifier (no I/O, no model); first matching rule wins. */
export function classifyFile(path: string): SmartDiffRole {
  const p = path.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
  for (const { role, patterns } of ROLE_PATTERNS) {
    if (patterns.some((re) => re.test(p))) return role;
  }
  return FALLBACK_ROLE;
}
