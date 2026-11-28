import { describe, it, expect } from "vitest";
import type { ConventionCandidate } from "@devdigest/shared";
import { buildConventionsSkill, evidenceLabel, timeAgo } from "./helpers";

const conv = (over: Partial<ConventionCandidate>): ConventionCandidate => ({
  id: "c1",
  rule: "Rule",
  category: "api layer",
  evidence_path: "src/api/index.js",
  evidence_line: 1,
  evidence_snippet: "export { default as axios } from './axiosConfig'",
  confidence: 0.5,
  status: "accepted",
  accepted: true,
  created_at: "2026-11-28T10:00:00Z",
  ...over,
});

describe("buildConventionsSkill", () => {
  it("merges only accepted conventions, grouped by category, with evidence", () => {
    const draft = buildConventionsSkill(
      [
        conv({ id: "a", rule: "Errors go through toast", category: "error handling", evidence_path: "src/ctx.jsx", evidence_line: 25 }),
        conv({ id: "b", rule: "Use the shared axios instance" }),
        conv({ id: "c", rule: "REJECTED RULE", status: "rejected", accepted: false }),
        conv({ id: "d", rule: "PENDING RULE", status: "pending", accepted: false }),
      ],
      "burnjohn/quick-blog",
    );
    expect(draft.name).toBe("repo-conventions");
    expect(draft.description).toBe("2 house conventions extracted from burnjohn/quick-blog");
    expect(draft.body).toContain("## error handling\nErrors go through toast\nDetected in `src/ctx.jsx:25`.");
    expect(draft.body).toContain("## api layer\nUse the shared axios instance");
    expect(draft.body.indexOf("## error handling")).toBeLessThan(draft.body.indexOf("## api layer"));
    expect(draft.body).not.toContain("REJECTED RULE");
    expect(draft.body).not.toContain("PENDING RULE");
    expect(draft.evidence_files).toEqual(["src/ctx.jsx", "src/api/index.js"]);
  });

  it("uses the singular for one convention", () => {
    expect(buildConventionsSkill([conv({})], "a/b").description).toBe("1 house convention extracted from a/b");
  });
});

describe("evidenceLabel", () => {
  it("shows a line range for a multi-line snippet", () => {
    expect(evidenceLabel(conv({ evidence_line: 33, evidence_snippet: "a\nb\nc\nd" }))).toBe("src/api/index.js:33-36");
    expect(evidenceLabel(conv({ evidence_line: null }))).toBe("src/api/index.js");
  });
});

describe("timeAgo", () => {
  it("formats minutes and hours", () => {
    const now = Date.parse("2026-11-28T10:19:00Z");
    expect(timeAgo("2026-11-28T10:00:00Z", now)).toBe("19m ago");
    expect(timeAgo("2026-11-28T07:00:00Z", now)).toBe("3h ago");
    expect(timeAgo("2026-11-28T10:18:50Z", now)).toBe("just now");
  });
});
