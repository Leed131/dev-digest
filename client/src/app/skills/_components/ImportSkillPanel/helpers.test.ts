import { describe, it, expect } from "vitest";
import type { SkillImportPreview } from "@devdigest/shared";
import { AUTO_TYPE, draftFromPreview } from "./helpers";

const P: SkillImportPreview = {
  name: "from-heading",
  description: "d",
  type: "rubric",
  body: "# From heading",
  source_file: "a.md",
  ignored_files: [],
  warnings: [],
  tokens: 3,
};

describe("draftFromPreview", () => {
  it("keeps the derived name and the file's type when nothing is set", () => {
    expect(draftFromPreview(P, { name: "  ", type: AUTO_TYPE })).toEqual({
      name: "from-heading",
      description: "d",
      type: "rubric",
      body: "# From heading",
    });
  });

  it("a typed name and a chosen type win", () => {
    expect(draftFromPreview(P, { name: " mine ", type: "security" })).toMatchObject({ name: "mine", type: "security" });
  });
});
