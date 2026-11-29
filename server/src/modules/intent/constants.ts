/** Intent layer limits. Mirrors the plan: ≤ 5 links, ≤ 4,000 chars per source. */
export const MAX_LINKS = 5;
export const MAX_SOURCE_CHARS = 4000;
/** Byte cap for one fetched URL (a bit above the char cap; text is cut afterwards). */
export const MAX_FETCH_BYTES = 64 * 1024;
/** Never log or store a longer source reference. */
export const MAX_REF_CHARS = 200;

/** Hosts the classifier may fetch (https only). Everything else → `not_allowed`. */
export const URL_ALLOWLIST: readonly string[] = [
  'github.com',
  'raw.githubusercontent.com',
  'gist.githubusercontent.com',
];

/** Repo spec/plan files that may be read at the PR head. */
export const SPEC_EXTENSIONS = ['md', 'mdx', 'txt'] as const;
