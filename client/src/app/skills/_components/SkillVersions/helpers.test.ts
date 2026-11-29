import { describe, it, expect } from "vitest";
import { diffStats, foldUnchanged, lineDiff } from "./helpers";

describe("lineDiff", () => {
  it("marks removed and added lines and keeps common ones", () => {
    const d = lineDiff("# Rule\nold line\nkeep", "# Rule\nnew line\nkeep\nextra");
    expect(d).toEqual([
      { kind: "same", text: "# Rule" },
      { kind: "del", text: "old line" },
      { kind: "add", text: "new line" },
      { kind: "same", text: "keep" },
      { kind: "add", text: "extra" },
    ]);
    expect(diffStats(d)).toEqual({ added: 2, removed: 1 });
  });

  it("identical bodies have no changes", () => {
    expect(diffStats(lineDiff("a\nb", "a\nb"))).toEqual({ added: 0, removed: 0 });
  });
});

describe("foldUnchanged", () => {
  it("keeps context around changes and folds the rest", () => {
    const before = ["a", "b", "c", "d", "e", "f", "g"].join("\n");
    const after = ["a", "b", "c", "d", "e", "f", "G"].join("\n");
    const rows = foldUnchanged(lineDiff(before, after), 2);
    expect(rows[0]).toEqual({ kind: "fold", count: 4 });
    expect(rows.slice(1).map((r) => ("text" in r ? `${r.kind}:${r.text}` : "fold"))).toEqual([
      "same:e",
      "same:f",
      "del:g",
      "add:G",
    ]);
  });
});
