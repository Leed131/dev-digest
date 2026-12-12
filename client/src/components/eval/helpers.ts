/* Pure helpers for the Eval Pipeline UI (no React). Unit-tested in helpers.test.ts. */
import type { EvalExpectation, EvalRunSummary } from "@devdigest/shared";
import { EvalExpectations } from "@devdigest/shared";

/** Metric colour tokens (design: recall blue, precision green, citation orange). */
export const METRIC_COLOR = {
  recall: "var(--accent)",
  precision: "var(--ok)",
  citation: "var(--warn)",
} as const;

/** 0.82 → "82%"; null → "—". */
export function pct(v: number | null | undefined): string {
  return v == null ? "—" : `${Math.round(v * 100)}%`;
}

/** Delta in percentage points between two ratios, rounded; null when either is missing. */
export function deltaPts(prev: number | null | undefined, next: number | null | undefined): number | null {
  if (prev == null || next == null) return null;
  return Math.round(next * 100) - Math.round(prev * 100);
}

export function money(v: number | null | undefined): string {
  if (v == null) return "—";
  if (v === 0) return "$0";
  return v < 0.01 ? `$${v.toFixed(4)}` : `$${v.toFixed(2)}`;
}

/** "2026-05-29T09:14:00Z" → "2026-05-29 09:14" (local time). */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Finished full-suite runs, oldest first — the only ones charts / deltas use (AC-23). */
export function suiteHistory(runs: EvalRunSummary[]): EvalRunSummary[] {
  return runs.filter((r) => r.scope === "suite" && r.status === "succeeded").slice().reverse();
}

/** Latest finished suite run and the one before it. */
export function latestPair(runs: EvalRunSummary[]): {
  latest: EvalRunSummary | null;
  previous: EvalRunSummary | null;
} {
  const h = suiteHistory(runs);
  return { latest: h[h.length - 1] ?? null, previous: h[h.length - 2] ?? null };
}

/** True when two runs were measured on different case sets (AC-32). */
export function datasetChanged(a: EvalRunSummary | null, b: EvalRunSummary | null): boolean {
  return !!a && !!b && a.dataset_version !== b.dataset_version;
}

export type Regression = { metric: "recall" | "precision" | "citation"; pts: number };

/** Metrics that dropped from previous → latest (for the alert banner). */
export function regressions(prev: EvalRunSummary | null, next: EvalRunSummary | null): Regression[] {
  if (!prev || !next) return [];
  const out: Regression[] = [];
  const pairs: [Regression["metric"], number | null, number | null][] = [
    ["recall", prev.metrics.recall, next.metrics.recall],
    ["precision", prev.metrics.precision, next.metrics.precision],
    ["citation", prev.metrics.grounding_pass_rate, next.metrics.grounding_pass_rate],
  ];
  for (const [metric, a, b] of pairs) {
    const d = deltaPts(a, b);
    if (d != null && d < 0) out.push({ metric, pts: -d });
  }
  return out;
}

export type DiffLine = { kind: "same" | "add" | "del"; text: string };

/** Line diff (LCS) of two prompts for the compare modal. */
export function lineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split("\n");
  const b = newText.split("\n");
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", text: a[i]! });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) out.push({ kind: "del", text: a[i++]! });
    else out.push({ kind: "add", text: b[j++]! });
  }
  while (i < m) out.push({ kind: "del", text: a[i++]! });
  while (j < n) out.push({ kind: "add", text: b[j++]! });
  return out;
}

/** Parse the expected-output editor text. */
export function parseExpectations(
  text: string,
): { ok: true; value: EvalExpectation[] } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const r = EvalExpectations.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    return { ok: false, error: issue ? `${issue.path.join(".")}: ${issue.message}` : "invalid" };
  }
  return { ok: true, value: r.data };
}

/** Skeleton expectation for the "Finding skeleton" button (first file of the diff). */
export function expectationSkeleton(diff: string): EvalExpectation {
  const m = /^\+\+\+ b\/(.+)$/m.exec(diff);
  return {
    kind: "must_find",
    file: m?.[1] ?? "src/file.ts",
    start_line: 1,
    end_line: 1,
    severity: "CRITICAL",
    category: "security",
    title: "",
  };
}

/** Chip text for a case row: "CRITICAL · security", or `empty []` when nothing must be found. */
export function caseChip(expectations: EvalExpectation[]): string {
  const first = expectations.find((e) => e.kind === "must_find");
  if (!first) return "empty []";
  return [first.severity, first.category].filter(Boolean).join(" · ") || "must_find";
}
