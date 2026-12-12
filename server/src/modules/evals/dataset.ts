/**
 * Eval Pipeline — dataset snapshot + version (Domain, pure).
 */
import { createHash } from 'node:crypto';
import type { EvalCaseSnapshot, EvalExpectation } from '@devdigest/shared';

/** Canonical expectation (fixed key order, nullish → null) so the hash is stable. */
function canonicalExpectation(e: EvalExpectation) {
  return {
    kind: e.kind,
    file: e.file,
    start_line: e.start_line,
    end_line: e.end_line,
    severity: e.severity ?? null,
    category: e.category ?? null,
    title: e.title ?? null,
  };
}

/**
 * Dataset version = first 8 hex chars of sha256 over the canonical JSON of the
 * cases (sorted by id; id + diff + expectations). Same cases ⇒ same version;
 * any edit / add / delete ⇒ a different version. The case name is NOT part of
 * the hash: renaming does not change what the agent is measured on.
 */
export function datasetVersion(cases: EvalCaseSnapshot[]): string {
  const canonical = [...cases]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((c) => ({
      id: c.id,
      input_diff: c.input_diff,
      expectations: c.expectations.map(canonicalExpectation),
    }));
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex').slice(0, 8);
}

/** Deep-copy cases into an immutable snapshot (structuredClone: no shared refs). */
export function buildSnapshot(cases: EvalCaseSnapshot[]): EvalCaseSnapshot[] {
  return cases.map((c) =>
    structuredClone({
      id: c.id,
      name: c.name,
      input_diff: c.input_diff,
      expectations: c.expectations,
    }),
  );
}
