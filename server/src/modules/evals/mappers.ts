/**
 * Eval Pipeline — row → API contract mappers (pure). Rows are snake_cased and
 * jsonb columns are parsed through the shared Zod contracts, so malformed
 * stored data surfaces as a clear error instead of leaking to the client.
 */
import {
  EvalCaseResult,
  EvalCaseSnapshot,
  EvalExpectations,
  EvalRunConfig,
  type EvalCaseRecord,
  type EvalCaseSource,
  type EvalRunDetail,
  type EvalRunSummary,
} from '@devdigest/shared';
import type { EvalCaseRow, EvalRunResultRow, EvalRunRow, EvalRunSummaryRow } from './repository.js';

const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

export function toCaseRecord(row: EvalCaseRow): EvalCaseRecord {
  const meta = (row.inputMeta ?? null) as { source?: EvalCaseSource } | null;
  return {
    id: row.id,
    owner_kind: row.ownerKind,
    owner_id: row.ownerId,
    name: row.name,
    status: row.status,
    input_diff: row.inputDiff ?? '',
    expectations: EvalExpectations.parse(row.expectedOutput ?? []),
    source_finding_id: row.sourceFindingId,
    source: meta?.source ?? null,
    notes: row.notes,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

export function toCaseSnapshot(row: EvalCaseRow): EvalCaseSnapshot {
  return EvalCaseSnapshot.parse({
    id: row.id,
    name: row.name,
    input_diff: row.inputDiff ?? '',
    expectations: row.expectedOutput ?? [],
  });
}

export function toRunSummary(row: EvalRunSummaryRow, agentName?: string | null): EvalRunSummary {
  return {
    id: row.id,
    agent_id: row.ownerId,
    agent_name: agentName ?? null,
    scope: row.scope,
    status: row.status,
    started_at: row.ranAt.toISOString(),
    finished_at: iso(row.finishedAt),
    dataset_version: row.datasetVersion,
    prompt_version: row.promptVersion,
    provider: row.provider,
    model: row.model,
    metrics: {
      recall: row.recall,
      precision: row.precision,
      grounding_pass_rate: row.citationAccuracy,
      invalid_citations: row.invalidCitations,
      cases_passed: row.casesPassed,
      cases_total: row.casesTotal,
    },
    cost_usd: row.costUsd,
    tokens_in: row.tokensIn,
    tokens_out: row.tokensOut,
    duration_ms: row.durationMs,
    trials: 1,
    error: row.error,
  };
}

export function toCaseResult(row: EvalRunResultRow): EvalCaseResult {
  return EvalCaseResult.parse({
    case_id: row.caseId,
    case_name: row.caseName,
    status: row.status,
    findings: row.findings,
    dropped: row.dropped,
    matched: row.matched,
    false_positives: row.falsePositives,
    cost_usd: row.costUsd,
    duration_ms: row.durationMs,
    error: row.error,
  });
}

export function toRunDetail(
  row: EvalRunRow,
  results: EvalRunResultRow[],
  agentName?: string | null,
): EvalRunDetail {
  return {
    ...toRunSummary(row, agentName),
    config: EvalRunConfig.parse(row.configSnapshot),
    cases_snapshot: EvalCaseSnapshot.array().parse(row.casesSnapshot),
    results: results.map(toCaseResult),
  };
}
