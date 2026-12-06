import { z } from 'zod';

/**
 * PR Brief building blocks: Intent, Blast radius, Risks, PR History,
 * Smart Diff. Composed into PrBrief.
 */

// ---- Intent ----
export const Intent = z.object({
  intent: z.string(),
  in_scope: z.array(z.string()),
  out_of_scope: z.array(z.string()),
});
export type Intent = z.infer<typeof Intent>;

// ---- Blast radius ----
export const ChangedSymbol = z.object({
  name: z.string(),
  file: z.string(),
  kind: z.string(),
});
export type ChangedSymbol = z.infer<typeof ChangedSymbol>;

export const BlastCaller = z.object({
  name: z.string(),
  file: z.string(),
  line: z.number().int(),
  /** Endpoints ("METHOD /path") registered in the caller's file, when known. */
  endpoints: z.array(z.string()).optional(),
  /** Cron schedules / jobs registered in the caller's file, when known. */
  crons: z.array(z.string()).optional(),
});
export type BlastCaller = z.infer<typeof BlastCaller>;

export const DownstreamImpact = z.object({
  symbol: z.string(),
  callers: z.array(BlastCaller),
  endpoints_affected: z.array(z.string()),
  crons_affected: z.array(z.string()),
});
export type DownstreamImpact = z.infer<typeof DownstreamImpact>;

/** Why the blast data is degraded (mirrors repo-intel's DegradedReason). */
export const BlastDegradedReason = z.enum([
  'flag_off',
  'index_failed',
  'index_partial',
  'repo_too_large',
  'no_data',
]);
export type BlastDegradedReason = z.infer<typeof BlastDegradedReason>;

export const BlastRadius = z.object({
  changed_symbols: z.array(ChangedSymbol),
  downstream: z.array(DownstreamImpact),
  summary: z.string(),
  // Additive + optional so older payloads still parse.
  degraded: z.boolean().optional(),
  reason: BlastDegradedReason.optional(),
  /** Flat, de-duplicated union of impacted endpoints ("METHOD /path"). */
  impacted_endpoints: z.array(z.string()).optional(),
  limits: z.object({ max_callers_per_symbol: z.number().int() }).optional(),
});
export type BlastRadius = z.infer<typeof BlastRadius>;

// ---- Risks ----
export const RiskSeverity = z.enum(['high', 'medium', 'low']);
export type RiskSeverity = z.infer<typeof RiskSeverity>;

/** A file reference inside a brief item; lines are optional hints. */
export const BriefFileRef = z.object({
  file: z.string().min(1),
  start_line: z.number().int().positive().nullish(),
  end_line: z.number().int().positive().nullish(),
});
export type BriefFileRef = z.infer<typeof BriefFileRef>;

export const Risk = z.object({
  /** Free-form category used as an icon hint (e.g. "security", "dependency", "performance"). */
  kind: z.string(),
  title: z.string().min(1),
  explanation: z.string(),
  severity: RiskSeverity,
  /** Every risk points at least at one file of the PR or of its blast radius. */
  file_refs: z.array(BriefFileRef).min(1),
});
export type Risk = z.infer<typeof Risk>;

export const Risks = z.object({
  risks: z.array(Risk),
});
export type Risks = z.infer<typeof Risks>;

// ---- PR History ----
export const PrHistoryItem = z.object({
  pr_number: z.number().int(),
  title: z.string(),
  merged_at: z.string(),
  author: z.string(),
  files_overlap: z.array(z.string()),
  notes: z.string(),
});
export type PrHistoryItem = z.infer<typeof PrHistoryItem>;

export const PrHistory = z.object({
  history: z.array(PrHistoryItem),
});
export type PrHistory = z.infer<typeof PrHistory>;

// ---- Smart Diff ----
export const SmartDiffRole = z.enum(['core', 'tests', 'wiring', 'docs', 'boilerplate']);
export type SmartDiffRole = z.infer<typeof SmartDiffRole>;

export const SmartDiffFile = z.object({
  path: z.string(),
  pseudocode_summary: z.string().nullish(),
  additions: z.number().int(),
  deletions: z.number().int(),
  finding_lines: z.array(z.number().int()),
});
export type SmartDiffFile = z.infer<typeof SmartDiffFile>;

export const SmartDiffGroup = z.object({
  role: SmartDiffRole,
  files: z.array(SmartDiffFile),
});
export type SmartDiffGroup = z.infer<typeof SmartDiffGroup>;

export const ProposedSplit = z.object({
  name: z.string(),
  files: z.array(z.string()),
});
export type ProposedSplit = z.infer<typeof ProposedSplit>;

export const SmartDiff = z.object({
  groups: z.array(SmartDiffGroup),
  split_suggestion: z.object({
    too_big: z.boolean(),
    total_lines: z.number().int(),
    proposed_splits: z.array(ProposedSplit),
  }),
});
export type SmartDiff = z.infer<typeof SmartDiff>;

// ---- Review focus ----
/** "Read these first": one file:line and why it matters. */
export const ReviewFocusItem = z.object({
  file: z.string().min(1),
  line: z.number().int().positive(),
  reason: z.string().min(1),
});
export type ReviewFocusItem = z.infer<typeof ReviewFocusItem>;

/** A fact the brief was generated without, and why. */
export const BriefMissingItem = z.enum(['intent', 'blast', 'specs']);
export type BriefMissingItem = z.infer<typeof BriefMissingItem>;

export const BriefMissing = z.object({
  item: BriefMissingItem,
  reason: z.string(),
});
export type BriefMissing = z.infer<typeof BriefMissing>;

export const BRIEF_MAX_RISKS = 8;
export const BRIEF_MAX_FOCUS = 6;

// ---- Composed PR Brief (pr_brief.json) ----
export const PrBrief = z.object({
  /** What the PR does and why (model-written, 1-3 sentences). */
  summary: z.string().min(1),
  risks: z.array(Risk).max(BRIEF_MAX_RISKS),
  review_focus: z.array(ReviewFocusItem).max(BRIEF_MAX_FOCUS),
  /** Snapshot of the facts the brief was built from; null when unavailable. */
  intent: Intent.nullable(),
  blast: BlastRadius.nullable(),
  /** Prior PRs are shown by the Blast radius card (L04); not part of the brief. */
  history: PrHistory.optional(),
  missing: z.array(BriefMissing),
});
export type PrBrief = z.infer<typeof PrBrief>;

/** What is stored in pr_brief.json: the brief plus generation metadata. */
export const PrBriefStored = PrBrief.extend({
  version: z.literal(1),
  head_sha: z.string(),
  generated_at: z.string(),
  model: z.string(),
  provider: z.string(),
  tokens_in: z.number().int().nonnegative(),
  tokens_out: z.number().int().nonnegative(),
  /** null when the price of the model is unknown (never shown as $0). */
  cost_usd: z.number().nonnegative().nullable(),
  /** Tokens of the assembled model input (tiktoken count), for the budget check. */
  input_tokens: z.number().int().nonnegative(),
});
export type PrBriefStored = z.infer<typeof PrBriefStored>;

/** API response of GET/POST /pulls/:id/brief. */
export const PrBriefRecord = PrBriefStored.extend({
  pr_id: z.string(),
  /** true when the PR head moved since the brief was generated. */
  stale: z.boolean(),
});
export type PrBriefRecord = z.infer<typeof PrBriefRecord>;
