import { describe, it, expect } from "vitest";
import { intentFailure } from "./helpers";

describe("intentFailure", () => {
  it("reads reason and model from the API error details", () => {
    const err = { details: { reason: "structured_output", model: "openrouter/google/gemma-4-31b-it:free" } };
    expect(intentFailure(err)).toEqual({
      reason: "structured_output",
      model: "openrouter/google/gemma-4-31b-it:free",
    });
  });
  it("falls back to unknown for anything unexpected", () => {
    expect(intentFailure(new Error("x"))).toEqual({ reason: "unknown", model: "?" });
    expect(intentFailure({ details: { reason: "<script>", model: 42 } })).toEqual({ reason: "unknown", model: "?" });
    expect(intentFailure(null)).toEqual({ reason: "unknown", model: "?" });
  });
});
