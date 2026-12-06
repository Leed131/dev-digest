import { describe, it, expect } from "vitest";
import { symbolLabel } from "./helpers";

describe("symbolLabel", () => {
  it("appends () for functions and methods only", () => {
    expect(symbolLabel("rateLimit", "function")).toBe("rateLimit()");
    expect(symbolLabel("run", "method")).toBe("run()");
    expect(symbolLabel("Config", "class")).toBe("Config");
    expect(symbolLabel("x")).toBe("x");
  });
});
