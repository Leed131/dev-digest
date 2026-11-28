import { describe, it, expect } from "vitest";
import type { FindingRecord } from "@devdigest/shared";
import { countBySeverity, visibleFindings } from "./helpers";

const f = (id: string, severity: FindingRecord["severity"], confidence = 0.9) =>
  ({ id, severity, confidence }) as FindingRecord;

const RUN = [f("s1", "SUGGESTION"), f("w1", "WARNING", 0.3), f("c1", "CRITICAL"), f("w2", "WARNING")];

describe("countBySeverity", () => {
  it("counts each level and reports 0 for missing ones", () => {
    expect(countBySeverity(RUN)).toEqual({ CRITICAL: 1, WARNING: 2, SUGGESTION: 1 });
    expect(countBySeverity([])).toEqual({ CRITICAL: 0, WARNING: 0, SUGGESTION: 0 });
  });
});

describe("visibleFindings", () => {
  it("sorts by severity when no filter is set", () => {
    expect(visibleFindings(RUN, false).map((x) => x.id)).toEqual(["c1", "w1", "w2", "s1"]);
  });

  it("keeps only the chosen severity", () => {
    expect(visibleFindings(RUN, false, "WARNING").map((x) => x.id)).toEqual(["w1", "w2"]);
  });

  it("applies the severity and confidence filters together", () => {
    expect(visibleFindings(RUN, true, "WARNING").map((x) => x.id)).toEqual(["w2"]);
  });
});
