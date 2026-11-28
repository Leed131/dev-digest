import { describe, it, expect } from "vitest";
import type { PrMeta } from "@devdigest/shared";
import { countPulls, filterPulls, parseSort } from "./helpers";

function pr(o: Partial<PrMeta>): PrMeta {
  return {
    id: `pr-${o.number ?? 1}`,
    number: 1,
    title: "Untitled",
    author: "octocat",
    branch: "feat/x",
    base: "main",
    head_sha: "abc123",
    additions: 1,
    deletions: 1,
    files_count: 1,
    status: "needs_review",
    opened_at: null,
    updated_at: null,
    score: null,
    ...o,
  };
}

const pulls = [
  pr({ number: 10, title: "Add rate limiting", status: "needs_review", updated_at: "2026-11-02T00:00:00Z" }),
  pr({ number: 11, title: "Fix login redirect", status: "reviewed", updated_at: "2026-11-03T00:00:00Z" }),
  pr({ number: 12, title: "Bump deps", status: "merged", updated_at: "2026-11-01T00:00:00Z" }),
  pr({ number: 13, title: "Rate limit docs", status: "needs_review", updated_at: null }),
];

const numbers = (rows: PrMeta[]) => rows.map((p) => p.number);

describe("filterPulls", () => {
  it("filters by status, then by title or number, newest first", () => {
    expect(numbers(filterPulls(pulls, { status: "all", query: "", sort: "newest" }))).toEqual([11, 10, 12, 13]);
    expect(numbers(filterPulls(pulls, { status: "needs_review", query: "", sort: "newest" }))).toEqual([10, 13]);
    // Case-insensitive title match, trimmed.
    expect(numbers(filterPulls(pulls, { status: "all", query: "  RATE ", sort: "newest" }))).toEqual([10, 13]);
    // Number match.
    expect(numbers(filterPulls(pulls, { status: "all", query: "12", sort: "newest" }))).toEqual([12]);
  });

  it("sorts oldest first (missing timestamps count as oldest) without mutating the input", () => {
    const before = numbers(pulls);
    expect(numbers(filterPulls(pulls, { status: "all", query: "", sort: "oldest" }))).toEqual([13, 12, 10, 11]);
    expect(numbers(pulls)).toEqual(before);
  });
});

describe("parseSort", () => {
  it("accepts known orders and falls back to newest", () => {
    expect(parseSort("oldest")).toBe("oldest");
    expect(parseSort("newest")).toBe("newest");
    expect(parseSort("bogus")).toBe("newest");
    expect(parseSort(null)).toBe("newest");
  });
});

describe("countPulls", () => {
  it("counts open (derived review statuses) and needs-review PRs", () => {
    expect(countPulls(pulls)).toEqual({ open: 3, needsReview: 2 });
  });
});
