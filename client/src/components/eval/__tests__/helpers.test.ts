/* helpers.test.ts — pure Eval Pipeline UI helpers (no React). */
import { describe, it, expect } from "vitest";
import type { EvalRunSummary } from "@devdigest/shared";
import {
  caseChip,
  datasetChanged,
  deltaPts,
  expectationSkeleton,
  latestPair,
  lineDiff,
  money,
  parseExpectations,
  pct,
  regressions,
  suiteHistory,
} from "../helpers";

function run(over: Partial<EvalRunSummary> & { id: string }): EvalRunSummary {
  return {
    agent_id: "a1",
    agent_name: "Security Reviewer",
    scope: "suite",
    status: "succeeded",
    started_at: "2026-12-10T10:00:00Z",
    finished_at: "2026-12-10T10:01:00Z",
    dataset_version: "abcd1234",
    prompt_version: 1,
    provider: "openrouter",
    model: "m",
    metrics: {
      recall: 0.5,
      precision: 1,
      grounding_pass_rate: 1,
      invalid_citations: 0,
      cases_passed: 4,
      cases_total: 8,
    },
    cost_usd: 0.01,
    tokens_in: 100,
    tokens_out: 10,
    duration_ms: 1000,
    trials: 1,
    error: null,
    ...over,
  };
}

describe("formatting", () => {
  it("pct / deltaPts / money", () => {
    expect(pct(0.824)).toBe("82%");
    expect(pct(null)).toBe("—");
    expect(deltaPts(0.78, 0.82)).toBe(4);
    expect(deltaPts(null, 0.82)).toBeNull();
    expect(money(0.234)).toBe("$0.23");
    expect(money(0.0021)).toBe("$0.0021");
    expect(money(null)).toBe("—");
  });
});

describe("history", () => {
  // API returns newest first.
  const runs = [
    run({ id: "r4", scope: "case" }),
    run({ id: "r3", status: "running" }),
    run({ id: "r2", metrics: { ...run({ id: "x" }).metrics, recall: 0.7, precision: 0.6 } }),
    run({ id: "r1" }),
  ];

  it("keeps only finished suite runs, oldest first", () => {
    expect(suiteHistory(runs).map((r) => r.id)).toEqual(["r1", "r2"]);
  });

  it("latestPair + regressions report only drops", () => {
    const { latest, previous } = latestPair(runs);
    expect(latest?.id).toBe("r2");
    expect(previous?.id).toBe("r1");
    expect(regressions(previous, latest)).toEqual([{ metric: "precision", pts: 40 }]);
  });

  it("datasetChanged compares dataset versions", () => {
    expect(datasetChanged(run({ id: "a" }), run({ id: "b" }))).toBe(false);
    expect(datasetChanged(run({ id: "a" }), run({ id: "b", dataset_version: "ffff0000" }))).toBe(true);
    expect(datasetChanged(null, run({ id: "b" }))).toBe(false);
  });
});

describe("lineDiff", () => {
  it("marks added and removed lines", () => {
    const d = lineDiff("a\nb\nc", "a\nc\nd");
    expect(d).toEqual([
      { kind: "same", text: "a" },
      { kind: "del", text: "b" },
      { kind: "same", text: "c" },
      { kind: "add", text: "d" },
    ]);
  });
});

describe("expected-output editor", () => {
  it("accepts a valid expectation list", () => {
    const r = parseExpectations(JSON.stringify([expectationSkeleton("+++ b/src/config.ts\n")]));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value[0]!.file).toBe("src/config.ts");
  });

  it("rejects broken JSON and an inverted line range", () => {
    expect(parseExpectations("[{").ok).toBe(false);
    const bad = parseExpectations(
      JSON.stringify([{ kind: "must_find", file: "a.ts", start_line: 9, end_line: 2 }]),
    );
    expect(bad.ok).toBe(false);
  });

  it("caseChip shows severity · category, or empty [] for must_not_flag only", () => {
    expect(caseChip([expectationSkeleton("")])).toBe("CRITICAL · security");
    expect(caseChip([{ kind: "must_not_flag", file: "a.ts", start_line: 1, end_line: 2 }])).toBe("empty []");
  });
});
