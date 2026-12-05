/** Onboarding tour constants (see specs/2026-12-05-onboarding-generator). */

/** Stored document version (`OnboardingTourStored.version`). */
export const TOUR_VERSION = 1;
/** AC-8: reading-path length. */
export const READING_PATH_SIZE = 10;
/** Critical-path rows shown (derived from the highest-ranked dependency chains). */
export const CRITICAL_PATH_SIZE = 8;
/** Directory edges kept for the diagram. */
export const DIAGRAM_MAX_EDGES = 12;
/** AC-15: top-ranked files whose facts may reach the LLM. */
export const FACT_FILE_CAP = 50;
/** AC-15: approximate input-token budget for the facts message. */
export const FACT_TOKEN_BUDGET = 6000;
/** Hard bound for the one structured LLM call (AC-21, AC-32). */
export const LLM_TIMEOUT_MS = 60_000;
/** First tasks kept from the LLM output. */
export const MAX_FIRST_TASKS = 5;
/** Commands shown when the LLM picks none that match a candidate. */
export const FALLBACK_COMMAND_COUNT = 6;
/** System prompt template name under `src/prompts/`. */
export const ONBOARDING_PROMPT = 'onboarding.system.md';
/** Structured-output schema name sent to the provider. */
export const ONBOARDING_SCHEMA_NAME = 'onboarding_tour';

/**
 * Path fragments excluded from the reading path and critical paths: tests,
 * generated, vendored, build output, lock files. Matched case-insensitively
 * against `/<path>` so a leading directory also matches (`vendor/x.ts`).
 */
export const EXCLUDED_PATH_FRAGMENTS = [
  '.test.',
  '.spec.',
  '/__tests__/',
  '/__mocks__/',
  '/__fixtures__/',
  '/test/',
  '/tests/',
  '/e2e/',
  '/vendor/',
  '/node_modules/',
  '/dist/',
  '/build/',
  '/.next/',
  '/generated/',
  '.generated.',
  '.min.',
  '.d.ts',
  '/migrations/',
  '.lock',
  'package-lock.json',
] as const;

/** Prompt-fact limits applied per cap level (largest first). */
export const CAP_LEVELS = [
  { files: FACT_FILE_CAP, scripts: 20, endpointsPerFile: 5, edges: 12, readmeChars: 3000 },
  { files: 40, scripts: 15, endpointsPerFile: 3, edges: 10, readmeChars: 1500 },
  { files: 25, scripts: 12, endpointsPerFile: 2, edges: 8, readmeChars: 600 },
  { files: 15, scripts: 8, endpointsPerFile: 1, edges: 6, readmeChars: 0 },
  { files: 10, scripts: 6, endpointsPerFile: 0, edges: 4, readmeChars: 0 },
] as const;
