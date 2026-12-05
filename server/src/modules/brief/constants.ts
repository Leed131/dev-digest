/** PR Brief constants (see specs/2026-12-05-pr-brief). Caps for items live in the contract. */

/** AC-16: the whole request (system prompt + user message) must stay under this budget. */
export const BRIEF_INPUT_BUDGET_TOKENS = 8000;
/** Trimming target: leaves margin for tokenizer differences between tiktoken and the provider. */
export const BRIEF_INPUT_TARGET_TOKENS = 7500;
/** Output cap of the one structured call; truncated output fails validation (AC-19). */
export const BRIEF_MAX_OUTPUT_TOKENS = 1500;
/** Hard bound for the one structured LLM call. */
export const LLM_TIMEOUT_MS = 60_000;
/** System prompt template name under `src/prompts/`. */
export const BRIEF_PROMPT = 'brief.system.md';
/** Structured-output schema name sent to the provider. */
export const BRIEF_SCHEMA_NAME = 'pr_brief';
/** Stored document version (`PrBriefStored.version`). */
export const BRIEF_VERSION = 1;

/** PR title is metadata: one line, capped. */
export const BRIEF_MAX_TITLE_CHARS = 300;

/**
 * Trim ladder, applied in this order until the request fits the target
 * (AC-17): specs, then callers, then description/issue + intent, then
 * per-file stats, then (last resort) the changed-symbol list. Each array is the
 * sequence of levels of one stage; level 0 is the untrimmed prompt.
 */
export const SPEC_DOC_LEVELS = [3, 2, 1, 0] as const; // documents kept (max)
export const CALLERS_PER_SYMBOL_LEVELS = [10, 5, 3, 1, 0] as const;
export const BODY_CHAR_LEVELS = [4000, 1500, 500, 0] as const;
/** 0 = full intent, 1 = summary only (scope lists dropped), 2 = no intent block. */
export const INTENT_LEVELS = [0, 1, 2] as const;
export const FILE_STAT_LEVELS = [300, 150, 60, 25] as const;
export const SYMBOL_CAP_LEVELS = [200, 60, 20, 8, 0] as const;
