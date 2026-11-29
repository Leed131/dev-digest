import { describe, it, expect } from "vitest";
import type { FindingRecord } from "@devdigest/shared";
import { partitionFindings, severityForLine } from "./comments";

const f = (over: Partial<FindingRecord>): FindingRecord => ({
  id: "f",
  severity: "WARNING",
  category: "bug",
  title: "t",
  file: "a.ts",
  start_line: 5,
  end_line: 5,
  rationale: "r",
  confidence: 0.5,
  review_id: "r1",
  accepted_at: null,
  dismissed_at: null,
  ...over,
});

describe("partitionFindings", () => {
  it("anchors on RIGHT:<start_line> and sends the rest to unanchored", () => {
    const a = f({ id: "a", start_line: 5 });
    const b = f({ id: "b", start_line: 5 });
    const c = f({ id: "c", start_line: 40 });
    const { matched, unanchored } = partitionFindings([a, b, c], new Set(["RIGHT:5", "LEFT:5"]));
    expect(matched.get("RIGHT:5")).toEqual([a, b]);
    expect(unanchored).toEqual([c]);
  });
});

describe("severityForLine", () => {
  it("covers the whole start..end range and picks the highest severity", () => {
    const list = [
      f({ id: "w", severity: "WARNING", start_line: 3, end_line: 6 }),
      f({ id: "c", severity: "CRITICAL", start_line: 5, end_line: 5 }),
    ];
    expect(severityForLine(list, 3)).toBe("WARNING");
    expect(severityForLine(list, 5)).toBe("CRITICAL");
    expect(severityForLine(list, 7)).toBeNull();
    expect(severityForLine(list, null)).toBeNull();
  });

  it("ignores dismissed findings", () => {
    expect(severityForLine([f({ dismissed_at: "2026-11-29T00:00:00Z" })], 5)).toBeNull();
  });
});
