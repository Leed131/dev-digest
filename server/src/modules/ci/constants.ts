import { fileURLToPath } from 'node:url';

/**
 * Export-to-CI module constants. Paths/names here are part of the contract
 * between the generated workflow, the agent-runner and the pull-sync.
 */

export const WORKFLOW_FILE = 'devdigest-review.yml';
export const WORKFLOW_PATH = `.github/workflows/${WORKFLOW_FILE}`;
export const CI_BRANCH = 'devdigest/ci';
export const PR_TITLE = 'Add DevDigest CI review';
export const COMMIT_MESSAGE = 'chore(ci): add DevDigest CI review';
export const ARTIFACT_NAME = 'devdigest-result';
export const RESULT_FILE = 'devdigest-result.json';

export const DEVDIGEST_DIR = '.devdigest';
export const MEMORY_PATH = `${DEVDIGEST_DIR}/memory.jsonl`;
export const RUNNER_PREFIX = `${DEVDIGEST_DIR}/runner`;

/** AC-41 caps. */
export const MAX_ARCHIVE_BYTES = 1_048_576;
export const MAX_RESULT_BYTES = 65_536;

/** AC-33: completed runs requested per installation per sync. */
export const SYNC_RUNS_PER_INSTALL = 20;
export const RUNS_PAGE_MAX = 50;
/** AC-54: CI runs shown on an agent's CI tab. */
export const AGENT_RUNS_MAX = 20;

/**
 * SHA-pinned actions used by the generated workflow (AC-21). SHAs resolved with
 * `git ls-remote https://github.com/actions/<name> refs/tags/<version>`
 * (lightweight tags → commit SHA). Never edit by hand without re-resolving.
 */
export const PINNED_ACTIONS = {
  checkout: { sha: '11bd71901bbe5b1630ceea73d27597364c9af683', version: 'v4.2.2' },
  setupNode: { sha: '39370e3970a6d050c480ffad4ff0ed4d3fdee5af', version: 'v4.1.0' },
  uploadArtifact: { sha: '65c4c4a1ddee5b72f698fdd19549f0f0fb45cf08', version: 'v4.6.0' },
} as const;

/** `<repo>/agent-runner/dist`, resolved from this file (server/src/modules/ci/). */
export const DEFAULT_RUNNER_DIST_DIR = fileURLToPath(
  new URL('../../../../agent-runner/dist', import.meta.url),
);

export const OPENROUTER_NOTICE = (model: string) =>
  `CI always runs through OpenRouter using the OPENROUTER_API_KEY repository secret — the model id "${model}" must be valid on OpenRouter.`;
