import type { SmartDiffRole } from '@devdigest/shared';

/** Display order of the groups (must equal `SmartDiffRole.options`). */
export const ROLE_ORDER: readonly SmartDiffRole[] = ['core', 'tests', 'wiring', 'docs', 'boilerplate'];

/** Role of a path no rule matches. */
export const FALLBACK_ROLE: SmartDiffRole = 'core';

/**
 * Classification rules, FIRST MATCH WINS, so the order matters:
 * boilerplate → tests → wiring → docs. Patterns run on a normalised path
 * (forward slashes, no leading `./`).
 *
 * Pinned decisions (see test/smart-diff-classify.test.ts):
 * - directory names (`dist`, `build`, `__snapshots__`, `test`, `tests`,
 *   `__tests__`, `.github`, `.claude`, `docs`) match a segment at ANY depth;
 *   so `src/build/x.ts` counts as boilerplate (accepted trade-off);
 * - `e2e/` matches at the repository root only;
 * - barrels are only `index.ts` / `index.js`;
 * - `package.json` (dependency manifest) is boilerplate, as in the design:
 *   a dependency bump is mechanical and pairs with its lock file. Scripts or
 *   config changes inside it are rare enough to accept the trade-off.
 */
const SEG = '(?:^|/)';
export const ROLE_PATTERNS: ReadonlyArray<{ role: SmartDiffRole; patterns: readonly RegExp[] }> = [
  {
    role: 'boilerplate',
    patterns: [
      /\.lock$/,
      /(?:^|\/)pnpm-lock\.yaml$/,
      /(?:^|\/)package-lock\.json$/,
      /(?:^|\/)yarn\.lock$/,
      /(?:^|\/)package\.json$/,
      new RegExp(`${SEG}dist/`),
      new RegExp(`${SEG}build/`),
      new RegExp(`${SEG}__snapshots__/`),
      /\.snap$/,
      /\.generated\./,
      /\.min\.js$/,
    ],
  },
  {
    role: 'tests',
    patterns: [
      /\.test\.tsx?$/,
      /\.spec\.tsx?$/,
      new RegExp(`${SEG}tests?/`),
      new RegExp(`${SEG}__tests__/`),
      /^e2e\//,
    ],
  },
  {
    role: 'wiring',
    patterns: [
      /(?:^|\/)index\.(?:ts|js)$/,
      /\.config\.[^/]+$/,
      /(?:^|\/)tsconfig[^/]*\.json$/,
      /(?:^|\/)\.eslintrc[^/]*$/,
      /(?:^|\/)\.env[^/]*$/,
      /(?:^|\/)docker-compose[^/]*\.ya?ml$/,
      new RegExp(`${SEG}\\.github/`),
      new RegExp(`${SEG}\\.claude/`),
    ],
  },
  {
    role: 'docs',
    patterns: [
      /\.md$/,
      new RegExp(`${SEG}docs/`),
      /(?:^|\/)README[^/]*$/,
      /(?:^|\/)CHANGELOG[^/]*$/,
      /(?:^|\/)LICENSE$/,
    ],
  },
];
