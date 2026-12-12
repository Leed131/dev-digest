/**
 * Eval Pipeline — mechanical scoring (Domain, pure).
 *
 * No I/O, no LLM, no framework imports: a finding satisfies an expectation iff
 * the normalized file paths are equal AND the inclusive line ranges overlap
 * AND — for a must_find that names a category — the finding has that category.
 * (A must_not_flag is location-only: anything reported there is a false positive.)
 * Limitations of this rule are documented in specs/eval-pipeline.md
 * ("Scoring limitations").
 */
import type {
  EvalCaseResult,
  EvalCaseSnapshot,
  EvalExpectation,
  EvalMetrics,
  EvalScoredFinding,
} from '@devdigest/shared';

/** Strip `a/`, `b/`, `./` prefixes and leading slashes; unify separators. */
export function normalizePath(p: string): string {
  let s = p.trim().replace(/\\/g, '/');
  s = s.replace(/^(?:a|b)\//, '');
  while (s.startsWith('./')) s = s.slice(2);
  return s.replace(/^\/+/, '');
}

/** Inclusive range overlap. */
export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  const a0 = Math.min(aStart, aEnd);
  const a1 = Math.max(aStart, aEnd);
  const b0 = Math.min(bStart, bEnd);
  const b1 = Math.max(bStart, bEnd);
  return a0 <= b1 && b0 <= a1;
}

export function matches(finding: EvalScoredFinding, exp: EvalExpectation): boolean {
  const sameSpot =
    normalizePath(finding.file) === normalizePath(exp.file) &&
    overlaps(finding.start_line, finding.end_line, exp.start_line, exp.end_line);
  if (!sameSpot) return false;
  // Location alone let an off-topic comment ("missing JSDoc") count as the
  // expected SSRF finding, so a wrong prompt could even raise recall.
  if (exp.kind === 'must_find' && exp.category) {
    return finding.category === exp.category;
  }
  return true;
}

/** Per-case scoring input: grounded findings + the dropped (invalid citation) ones. */
export interface CaseOutcome {
  findings: EvalScoredFinding[];
  dropped: { finding: EvalScoredFinding; reason: string }[];
}

export interface CaseScore {
  status: 'passed' | 'failed';
  matched: EvalCaseResult['matched'];
  false_positives: EvalCaseResult['false_positives'];
  /** grounded findings that matched ≥ 1 must_find */
  truePositives: number;
  /** grounded findings that matched ≥ 1 must_not_flag */
  falsePositives: number;
  mustFindTotal: number;
  mustFindHit: number;
}

export function scoreCase(snapshot: EvalCaseSnapshot, outcome: CaseOutcome): CaseScore {
  const matched: CaseScore['matched'] = [];
  const fps: CaseScore['false_positives'] = [];
  const tp = new Set<number>();
  const fp = new Set<number>();
  let mustFindTotal = 0;
  let mustFindHit = 0;

  snapshot.expectations.forEach((exp, ei) => {
    const hits: number[] = [];
    outcome.findings.forEach((f, fi) => {
      if (matches(f, exp)) hits.push(fi);
    });
    if (exp.kind === 'must_find') {
      mustFindTotal += 1;
      if (hits.length > 0) {
        mustFindHit += 1;
        matched.push({ expectation_index: ei, finding_indexes: hits });
        hits.forEach((i) => tp.add(i));
      }
    } else if (hits.length > 0) {
      fps.push({ expectation_index: ei, finding_indexes: hits });
      hits.forEach((i) => fp.add(i));
    }
  });

  const passed = mustFindHit === mustFindTotal && fps.length === 0;
  return {
    status: passed ? 'passed' : 'failed',
    matched,
    false_positives: fps,
    truePositives: tp.size,
    falsePositives: fp.size,
    mustFindTotal,
    mustFindHit,
  };
}

/** A scored case as the aggregate sees it (`error` cases carry no score). */
export type AggregateInput =
  | { status: 'error' }
  | { status: 'passed' | 'failed'; score: CaseScore; outcome: CaseOutcome };

const ratio = (num: number, den: number): number | null => (den === 0 ? null : num / den);

/**
 * Run-level metrics. Errored cases count in cases_total (not passed) but are
 * excluded from the recall / precision / grounding denominators.
 */
export function aggregate(cases: AggregateInput[]): EvalMetrics {
  let mustFindTotal = 0;
  let mustFindHit = 0;
  let tp = 0;
  let fp = 0;
  let grounded = 0;
  let raw = 0;
  let passed = 0;
  for (const c of cases) {
    if (c.status === 'error') continue;
    if (c.status === 'passed') passed += 1;
    mustFindTotal += c.score.mustFindTotal;
    mustFindHit += c.score.mustFindHit;
    tp += c.score.truePositives;
    fp += c.score.falsePositives;
    grounded += c.outcome.findings.length;
    raw += c.outcome.findings.length + c.outcome.dropped.length;
  }
  return {
    recall: ratio(mustFindHit, mustFindTotal),
    precision: ratio(tp, tp + fp),
    grounding_pass_rate: ratio(grounded, raw),
    invalid_citations: raw - grounded,
    cases_passed: passed,
    cases_total: cases.length,
  };
}
