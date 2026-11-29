import { z } from 'zod';

/**
 * Intent layer: what a PR is meant to do, derived BEFORE review by a separate
 * cheap model call from PR text, linked sources and the file/hunk-header
 * outline (never diff bodies).
 */

export const IntentSourceKind = z.enum(['pr', 'issue', 'spec', 'url']);
export type IntentSourceKind = z.infer<typeof IntentSourceKind>;

export const IntentSourceStatus = z.enum(['ok', 'unavailable', 'not_allowed', 'truncated']);
export type IntentSourceStatus = z.infer<typeof IntentSourceStatus>;

/** One source the classifier read (or tried to read). `ref` carries no URL query string. */
export const IntentSource = z.object({
  kind: IntentSourceKind,
  ref: z.string(),
  status: IntentSourceStatus,
  chars: z.number().int(),
});
export type IntentSource = z.infer<typeof IntentSource>;

/** What the classifier model returns (strict JSON schema; all fields required). */
export const IntentClassification = z.object({
  summary: z.string(),
  in_scope: z.array(z.string()),
  out_of_scope: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  missing_context: z.array(z.string()),
});
export type IntentClassification = z.infer<typeof IntentClassification>;

export const FindingScope = z.enum(['in_scope', 'out_of_scope']);
export type FindingScope = z.infer<typeof FindingScope>;

/** Intent as it is injected into the reviewer prompt and filters findings. */
export const ReviewIntent = IntentClassification.extend({
  sources: z.array(IntentSource),
});
export type ReviewIntent = z.infer<typeof ReviewIntent>;

/** Per-section prompt size estimate of the classifier call (tokens). */
export const IntentPromptTokens = z.object({
  title: z.number().int(),
  body: z.number().int(),
  sources: z.number().int(),
  files: z.number().int(),
  total: z.number().int(),
});
export type IntentPromptTokens = z.infer<typeof IntentPromptTokens>;

/** Intent section of a run trace. */
export const TraceIntent = z.object({
  provider: z.string().nullish(),
  model: z.string().nullish(),
  /** True when a stored intent for the same head sha was reused (no model call). */
  reused: z.boolean(),
  head_sha: z.string().nullish(),
  confidence: z.number().nullish(),
  sources: z.array(IntentSource),
  missing_context: z.array(z.string()),
  tokens_in: z.number().int().nullish(),
  tokens_out: z.number().int().nullish(),
  cost_usd: z.number().nullish(),
  duration_ms: z.number().int().nullish(),
  prompt_tokens: IntentPromptTokens.nullish(),
});
export type TraceIntent = z.infer<typeof TraceIntent>;
