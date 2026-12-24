import { describe, expect, it } from "vitest";
import { DEFAULT_PERIOD, parsePeriod, periodQuery, validateRange, withPeriod } from "./period";

const params = (q: string) => new URLSearchParams(q);
const NOW = new Date(2026, 11, 24, 12);

describe("period in the URL", () => {
  it.each([
    ["", DEFAULT_PERIOD],
    ["period=1d", { kind: "days", days: 1 }],
    ["period=custom&from=2026-01-01&to=2026-01-07", { kind: "custom", from: "2026-01-01", to: "2026-01-07" }],
    ["period=custom&from=2026-01-07&to=2026-01-01", DEFAULT_PERIOD],
    ["period=custom&from=2026-02-30&to=2026-03-01", DEFAULT_PERIOD],
    ["period=junk", DEFAULT_PERIOD],
  ])("parses %j", (query, expected) => {
    expect(parsePeriod(params(query))).toEqual(expected);
  });

  it("keeps other params and drops stale dates", () => {
    const next = withPeriod(params("tab=stats&period=custom&from=2026-01-01&to=2026-01-02"), { kind: "days", days: 1 });
    expect(next.toString()).toBe("tab=stats&period=1d");
  });
});

it("a custom range covers both days fully, in local time", () => {
  const query = new URLSearchParams(periodQuery({ kind: "custom", from: "2026-12-01", to: "2026-12-02" }));
  expect(query.get("from")).toBe(new Date(2026, 11, 1).toISOString());
  expect(query.get("to")).toBe(new Date(2026, 11, 3).toISOString());
});

it.each([
  ["", "2026-12-01", "incomplete"],
  ["2026-12-05", "2026-12-01", "reversed"],
  ["2026-12-25", "2026-12-26", "future"],
  ["2025-01-01", "2026-12-01", "tooLong"],
  ["2026-12-24", "2026-12-24", null],
])("validateRange(%j, %j) → %j", (from, to, expected) => {
  expect(validateRange(from, to, NOW)).toBe(expected);
});
