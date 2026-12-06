import { describe, it, expect } from "vitest";
import { activeKeyFor } from "./helpers";

describe("activeKeyFor", () => {
  it("AC-1: the repo tour route activates the Onboarding Tour entry", () => {
    expect(activeKeyFor("/repos/x/tour")).toBe("onboarding-tour");
  });

  it("AC-1: the add-repo wizard route does not activate it", () => {
    expect(activeKeyFor("/onboarding")).not.toBe("onboarding-tour");
    expect(activeKeyFor("/onboarding")).toBe("");
  });

  it("keeps the other mappings", () => {
    expect(activeKeyFor("/repos/x/pulls")).toBe("pulls");
    expect(activeKeyFor("/repos/x/context")).toBe("context");
  });
});
