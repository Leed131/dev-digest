/**
 * Multi-agent review module constants.
 */
import type { Severity } from '@devdigest/shared';

/** Lines added on each side of a finding's range before overlap is tested. */
export const LINE_WIDEN = 3;

/** Minimum title-token Jaccard similarity for two findings to match (when categories differ). */
export const JACCARD_MIN = 0.3;

/** Max characters of a take's note (the finding's rationale, truncated). */
export const NOTE_MAX = 140;

/** Number of most recent successful local runs averaged for an agent's estimate. */
export const ESTIMATE_WINDOW = 5;

/** Max multi-agent runs returned for a PR or repo (newest first). */
export const RECENT_LIMIT = 10;

/** Column name used when the run's agent was deleted. */
export const DELETED_AGENT_NAME = 'Deleted agent';

/** Higher = more severe. */
export const SEVERITY_RANK: Record<Severity, number> = {
  CRITICAL: 3,
  WARNING: 2,
  SUGGESTION: 1,
};
