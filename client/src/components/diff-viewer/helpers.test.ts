/** Pure diff-viewer helpers: patch parsing and the focus line resolver. */
import { describe, it, expect } from "vitest";
import { parsePatch, resolveFocusLine } from "./helpers";

// new-side lines: 10 ctx, 11 add, 12 add, 13 ctx; the deletion has no new number
const patch = "@@ -10,3 +10,4 @@\n a\n+b\n+c\n-old\n d";
const lines = parsePatch(patch);

describe("resolveFocusLine", () => {
  it("AC-10: returns the exact right-side line for an added line", () => {
    expect(resolveFocusLine(lines, 11)).toBe(11);
  });

  it("AC-10: returns the exact right-side line for a context line", () => {
    expect(resolveFocusLine(lines, 10)).toBe(10);
  });

  it("AC-11: a line outside the hunk resolves to the nearest line within 20", () => {
    expect(resolveFocusLine(lines, 20)).toBe(13);
    expect(resolveFocusLine(lines, 5)).toBe(10);
  });

  it("AC-11: nothing within 20 lines falls back to the file top (null)", () => {
    expect(resolveFocusLine(lines, 34)).toBeNull();
    expect(resolveFocusLine(lines, 100)).toBeNull();
  });

  it("AC-11: exactly 20 away is still near, 21 is not", () => {
    expect(resolveFocusLine(lines, 33)).toBe(13);
    expect(resolveFocusLine(lines, 34)).toBeNull();
  });

  it("AC-11: no line, an empty patch or a binary file never throws", () => {
    expect(resolveFocusLine(lines, null)).toBeNull();
    expect(resolveFocusLine(lines, undefined)).toBeNull();
    expect(resolveFocusLine(parsePatch(null), 3)).toBeNull();
  });
});
