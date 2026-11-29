import { describe, it, expect } from "vitest";
import { percent } from "./helpers";

describe("percent", () => {
  it("rounds a ratio to a whole percent", () => {
    expect(percent(0.0714)).toBe(7);
    expect(percent(0.5)).toBe(50);
    expect(percent(1)).toBe(100);
  });

  it("treats missing or invalid values as 0 and clamps to 0..100", () => {
    expect(percent(undefined)).toBe(0);
    expect(percent(null)).toBe(0);
    expect(percent(Number.NaN)).toBe(0);
    expect(percent(1.7)).toBe(100);
    expect(percent(-0.2)).toBe(0);
  });
});
