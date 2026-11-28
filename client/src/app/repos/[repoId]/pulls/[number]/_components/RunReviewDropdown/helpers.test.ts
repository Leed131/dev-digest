import { describe, it, expect } from "vitest";
import type { ReviewRecord } from "@devdigest/shared";
import { avgCostByAgent, estimateSelectionCost, toggleId } from "./helpers";

const rev = (agent_id: string | null, cost_usd: number | null, kind: "review" | "summary" = "review") =>
  ({ agent_id, cost_usd, kind }) as ReviewRecord;

describe("RunReviewDropdown helpers", () => {
  it("averages priced review runs per agent and skips unknown costs and summaries", () => {
    const avg = avgCostByAgent([rev("a", 0.001), rev("a", 0.003), rev("a", null), rev("b", 0.5, "summary"), rev(null, 1)]);
    expect(avg.get("a")).toBeCloseTo(0.002);
    expect(avg.has("b")).toBe(false);
  });

  it("sums the estimate of the selection, null when nothing is known", () => {
    const avg = new Map([["a", 0.002], ["b", 0.001]]);
    expect(estimateSelectionCost(["a", "b", "c"], avg)).toBeCloseTo(0.003);
    expect(estimateSelectionCost(["c"], avg)).toBeNull();
    expect(estimateSelectionCost([], avg)).toBeNull();
  });

  it("toggles an id", () => {
    expect(toggleId(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleId(["a", "b"], "a")).toEqual(["b"]);
  });
});
