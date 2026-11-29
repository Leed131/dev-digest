import { describe, it, expect } from "vitest";
import type { FindingRecord, ReviewRecord, SmartDiff } from "@devdigest/shared";
import { firstSentence, latestSummary, riskFromFindings, roleCounts } from "./helpers";

const f = (severity: string, dismissed = false) =>
  ({ severity, dismissed_at: dismissed ? "2026-11-29T00:00:00Z" : null }) as unknown as FindingRecord;

describe("riskFromFindings", () => {
  it("claims no risk before the first review", () => {
    expect(riskFromFindings(false, [])).toBeNull();
  });
  it("maps the worst active severity to a risk level", () => {
    expect(riskFromFindings(true, [f("WARNING"), f("CRITICAL")])).toBe("high");
    expect(riskFromFindings(true, [f("SUGGESTION"), f("WARNING")])).toBe("medium");
    expect(riskFromFindings(true, [f("SUGGESTION")])).toBe("low");
    expect(riskFromFindings(true, [])).toBe("low");
  });
  it("ignores dismissed findings", () => {
    expect(riskFromFindings(true, [f("CRITICAL", true), f("WARNING")])).toBe("medium");
  });
});

describe("latestSummary", () => {
  it("returns the newest non-empty summary", () => {
    const reviews = [
      { created_at: "2026-11-29T10:00:00Z", summary: "old" },
      { created_at: "2026-11-29T12:00:00Z", summary: "  " },
      { created_at: "2026-11-29T11:00:00Z", summary: "newer" },
    ] as ReviewRecord[];
    expect(latestSummary(reviews)).toBe("newer");
    expect(latestSummary([])).toBeNull();
  });
});

describe("roleCounts", () => {
  it("keeps Smart Diff order and skips empty roles", () => {
    const smart = {
      groups: [
        { role: "core", files: [{}, {}] },
        { role: "tests", files: [] },
        { role: "boilerplate", files: [{}] },
      ],
      split_suggestion: { too_big: false, total_lines: 0, proposed_splits: [] },
    } as unknown as SmartDiff;
    expect(roleCounts(smart)).toEqual([
      { role: "core", count: 2 },
      { role: "boilerplate", count: 1 },
    ]);
    expect(roleCounts(undefined)).toEqual([]);
  });
});

describe("firstSentence", () => {
  it("keeps only the first sentence of a paragraph", () => {
    expect(firstSentence("Adds timeouts (e.g. 45s). Not for merge. Has bugs.")).toBe("Adds timeouts (e.g. 45s).");
    expect(firstSentence("  No terminal punctuation  ")).toBe("No terminal punctuation");
  });
});
