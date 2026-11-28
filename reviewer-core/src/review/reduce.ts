import type { Finding, Review, UnifiedDiff } from '@devdigest/shared';
import { gateTriggered } from '../output/to-review.js';

/**
 * Reduce + slice helpers for map-reduce reviews. Pure (no DB / `this`), so they
 * live in the engine and are shared by the server and the CI runner.
 */

/**
 * Per-severity penalty subtracted from a perfect 100. Chosen so the score
 * tracks the findings the UI actually shows: 0 findings ⇒ 100, one suggestion
 * ⇒ 97, one warning ⇒ 88, one critical ⇒ 65.
 */
const SEVERITY_PENALTY: Record<Finding['severity'], number> = {
  CRITICAL: 35,
  WARNING: 12,
  SUGGESTION: 3,
};

/**
 * Deterministic 0–100 quality score derived from the (grounded) findings —
 * NOT the model's self-reported `score`, which has no anchor and drifts wildly
 * between models (a cheap model can "approve" with zero findings yet emit 10).
 * This mirrors how the review *event* is already computed from severities in
 * `to-review.ts`, so the number on screen can never contradict the findings
 * beneath it.
 */
export function scoreFromFindings(findings: Finding[]): number {
  const penalty = findings.reduce((sum, f) => sum + (SEVERITY_PENALTY[f.severity] ?? 0), 0);
  return Math.max(0, Math.min(100, 100 - penalty));
}

/**
 * Deterministic verdict derived from the (grounded) findings — the same rule
 * `toReviewPayload` uses for the GitHub review event under the default
 * `critical` gate: no findings ⇒ approve; any CRITICAL ⇒ request_changes;
 * otherwise ⇒ comment. The model's own verdict is produced BEFORE grounding
 * (it can say request_changes about findings the gate then drops), so it is
 * never used as the result.
 */
export function verdictFromFindings(findings: Finding[]): Review['verdict'] {
  if (findings.length === 0) return 'approve';
  return gateTriggered(findings, 'critical') ? 'request_changes' : 'comment';
}

/** Verdict severity order for the reduce step (worst verdict wins). */
const VERDICT_RANK: Record<string, number> = {
  request_changes: 2,
  comment: 1,
  approve: 0,
};

/**
 * Merge N partial Reviews (one per mapped file/chunk) into a single Review:
 * concat findings, take the worst verdict, mean score, joined summaries.
 */
export function reduceReviews(partials: Review[]): Review {
  if (partials.length === 1) return partials[0]!;
  const findings = partials.flatMap((p) => p.findings);
  let verdict: Review['verdict'] = 'approve';
  for (const p of partials) {
    if ((VERDICT_RANK[p.verdict] ?? 0) > (VERDICT_RANK[verdict] ?? 0)) verdict = p.verdict;
  }
  const score = partials.length
    ? Math.round(partials.reduce((s, p) => s + p.score, 0) / partials.length)
    : 0;
  const summary = partials.map((p) => p.summary).filter(Boolean).join(' ');
  return { verdict, score, summary, findings };
}

/** Does this `diff --git` header line describe `path` (new side, exact match)? */
function isGitHeaderFor(line: string, path: string): boolean {
  return (
    line === `diff --git a/${path} b/${path}` ||
    // rename / copy: `diff --git a/<old> b/<path>`
    line.endsWith(` b/${path}`) ||
    // quoted names (git quotes paths with special characters)
    line.endsWith(` "b/${path}"`) ||
    // --no-prefix diffs: `diff --git <path> <path>`
    line === `diff --git ${path} ${path}`
  );
}

/** Does this `+++ ` line name `path` exactly (ignoring a trailing tab + timestamp)? */
function isNewSideHeaderFor(line: string, path: string): boolean {
  const p = line.slice(4).replace(/\t.*$/, '').trim();
  return p === `b/${path}` || p === path || p === `"b/${path}"`;
}

/**
 * Extract the slice of the unified diff for a single file (for map chunks).
 *
 * 1. Sections that start at a `diff --git` header naming exactly `path`
 *    (`foo.ts` must not match `foo.ts.bak`).
 * 2. Diffs without `diff --git` headers: the `--- / +++ <path>` section up to
 *    the next file header.
 * 3. Last resort: synthesize the file headers + one `@@` line per parsed hunk,
 *    so the chunk still tells the model which lines changed instead of being
 *    an empty diff.
 */
export function sliceDiff(diff: UnifiedDiff, path: string): string {
  const lines = diff.raw.split('\n');

  const out: string[] = [];
  let capture = false;
  for (const line of lines) {
    if (line.startsWith('diff --git')) capture = isGitHeaderFor(line, path);
    if (capture) out.push(line);
  }
  if (out.length > 0) return out.join('\n');

  const plain: string[] = [];
  capture = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const next = lines[i + 1];
    if (line.startsWith('--- ') && next !== undefined && next.startsWith('+++ ')) {
      capture = isNewSideHeaderFor(next, path);
    } else if (line.startsWith('diff ')) {
      capture = false;
    }
    if (capture) plain.push(line);
  }
  if (plain.length > 0) return plain.join('\n');

  const f = diff.files.find((x) => x.path === path);
  if (!f) return diff.raw;
  const header = `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}`;
  const hunks = f.hunks.map(
    (h) => `@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@`,
  );
  return [header, ...hunks].join('\n');
}
