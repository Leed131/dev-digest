/** Changed files inspected for prior history (a PR can touch hundreds). */
export const MAX_FILES = 10;
/** Recent commits listed per file. */
export const COMMITS_PER_FILE = 5;
/** Distinct commits resolved to PRs (bounds the number of GitHub calls). */
export const MAX_COMMITS = 20;
/** Prior PRs returned. */
export const MAX_PRS = 5;
/** Paths named in a PR's `notes` line before "+N more". */
export const NOTE_PATHS = 3;
/** GitHub calls in flight at once (keeps clear of secondary rate limits). */
export const GITHUB_CONCURRENCY = 3;
