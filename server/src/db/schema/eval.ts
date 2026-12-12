import {
  pgTable,
  uuid,
  text,
  integer,
  jsonb,
  timestamp,
  doublePrecision,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { workspaces } from './core';
import { pullRequests } from './pulls';
import { findings } from './reviews';

// ============================================================ Eval / Conformance / Compose

export const evalCases = pgTable(
  'eval_cases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    ownerKind: text('owner_kind', { enum: ['skill', 'agent'] }).notNull(),
    ownerId: uuid('owner_id').notNull(),
    name: text('name').notNull(),
    inputDiff: text('input_diff'),
    inputFiles: jsonb('input_files'),
    inputMeta: jsonb('input_meta'),
    // L06 Eval Pipeline: an array of EvalExpectation ({ kind, file, start_line, end_line, ... }).
    expectedOutput: jsonb('expected_output'),
    notes: text('notes'),
    // draft = a dismissed-finding case waiting for confirmation; only `active` cases run.
    status: text('status', { enum: ['draft', 'active', 'disabled'] })
      .notNull()
      .default('active'),
    sourceFindingId: uuid('source_finding_id').references(() => findings.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    ownerIdx: index('eval_cases_owner_idx').on(t.ownerKind, t.ownerId),
    sourceUq: uniqueIndex('eval_cases_owner_source_uq').on(t.ownerId, t.sourceFindingId),
  }),
);

/**
 * One eval run = the owner (agent) executed on a frozen snapshot of its active
 * cases. The template shipped a per-case run row; L06 re-shapes it into a
 * suite run and moves per-case rows into `eval_run_results`.
 */
export const evalRuns = pgTable(
  'eval_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    ownerKind: text('owner_kind', { enum: ['skill', 'agent'] }).notNull().default('agent'),
    ownerId: uuid('owner_id').notNull(),
    scope: text('scope', { enum: ['suite', 'case'] }).notNull().default('suite'),
    status: text('status', { enum: ['running', 'succeeded', 'failed'] })
      .notNull()
      .default('running'),
    ranAt: timestamp('ran_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    datasetVersion: text('dataset_version').notNull(),
    promptVersion: integer('prompt_version').notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    configSnapshot: jsonb('config_snapshot').notNull(),
    casesSnapshot: jsonb('cases_snapshot').notNull(),
    casesPassed: integer('cases_passed').notNull().default(0),
    casesTotal: integer('cases_total').notNull().default(0),
    recall: doublePrecision('recall'),
    precision: doublePrecision('precision'),
    // Grounding pass rate (template name kept): grounded findings / raw findings.
    citationAccuracy: doublePrecision('citation_accuracy'),
    invalidCitations: integer('invalid_citations').notNull().default(0),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    durationMs: integer('duration_ms'),
    costUsd: doublePrecision('cost_usd'),
    error: text('error'),
  },
  (t) => ({
    ownerRanIdx: index('eval_runs_owner_ran_idx').on(t.ownerId, t.ranAt),
  }),
);

/** Per-case outcome of one eval run. `case_id` has no FK: the case may be deleted later. */
export const evalRunResults = pgTable(
  'eval_run_results',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => evalRuns.id, { onDelete: 'cascade' }),
    caseId: uuid('case_id').notNull(),
    caseName: text('case_name').notNull(),
    status: text('status', { enum: ['passed', 'failed', 'error'] }).notNull(),
    findings: jsonb('findings').notNull(),
    dropped: jsonb('dropped').notNull(),
    matched: jsonb('matched').notNull(),
    falsePositives: jsonb('false_positives').notNull(),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    costUsd: doublePrecision('cost_usd'),
    durationMs: integer('duration_ms').notNull().default(0),
    error: text('error'),
  },
  (t) => ({ runIdx: index('eval_run_results_run_idx').on(t.runId) }),
);

export const conformanceChecks = pgTable('conformance_checks', {
  id: uuid('id').primaryKey().defaultRandom(),
  prId: uuid('pr_id')
    .notNull()
    .references(() => pullRequests.id, { onDelete: 'cascade' }),
  specId: text('spec_id').notNull(),
  completenessPct: doublePrecision('completeness_pct'),
  items: jsonb('items'),
});

export const composedReviews = pgTable('composed_reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  prId: uuid('pr_id')
    .notNull()
    .references(() => pullRequests.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  verdict: text('verdict'),
  postedAt: timestamp('posted_at', { withTimezone: true }),
  githubReviewId: text('github_review_id'),
});
