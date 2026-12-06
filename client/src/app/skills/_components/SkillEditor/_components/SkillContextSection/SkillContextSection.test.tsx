import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ContextDoc, Skill } from "@devdigest/shared";
import skillsMessages from "../../../../../../../messages/en/skills.json";
import contextMessages from "../../../../../../../messages/en/projectContext.json";

const doc = (path: string, type: ContextDoc["type"]): ContextDoc => ({
  path,
  name: path.slice(path.lastIndexOf("/") + 1),
  folder: path.slice(0, path.lastIndexOf("/")),
  type,
  tokens: 10,
  used_by: 0,
});

let SAVED: { paths: string[] };
const mutate = vi.fn();
vi.mock("../../../../../../lib/hooks/project-context", () => ({
  useContextDocs: () => ({
    data: {
      repo_id: "r1",
      ref: "main",
      available: true,
      docs: [doc("specs/public-api.md", "specs"), doc("docs/architecture.md", "docs")],
    },
    isLoading: false,
    isError: false,
  }),
  useContextDocContent: () => ({ data: undefined, isLoading: false, isError: false }),
  useSkillContextDocs: () => ({ data: SAVED, isLoading: false }),
  useSetSkillContextDocs: () => ({ mutate, isPending: false }),
}));
vi.mock("../../../../../../lib/repo-context", () => ({
  useActiveRepo: () => ({
    repos: [{ id: "r1", full_name: "acme/payments-api" }],
    activeRepo: { id: "r1", full_name: "acme/payments-api" },
  }),
}));

import { SkillContextSection } from "./SkillContextSection";

const SKILL = { id: "s1", name: "pr-quality-rubric" } as Skill;
const renderSection = () =>
  render(
    <NextIntlClientProvider locale="en" messages={{ skills: skillsMessages, projectContext: contextMessages }}>
      <SkillContextSection skill={SKILL} />
    </NextIntlClientProvider>,
  );

beforeEach(() => {
  mutate.mockReset();
  SAVED = { paths: ["specs/public-api.md"] };
});
afterEach(cleanup);

describe("Skill editor → Project context to use", () => {
  it("shows the section title, the inheritance hint and the attached count", () => {
    renderSection();
    expect(screen.getByRole("heading", { name: "Project context to use" })).toBeInTheDocument();
    expect(screen.getByText("Any agent using this skill inherits these documents.")).toBeInTheDocument();
    expect(screen.getByText("1 attached")).toBeInTheDocument();
  });

  it("saves the path of a newly attached document", () => {
    renderSection();
    fireEvent.click(screen.getByRole("checkbox", { name: "architecture.md" }));
    expect(mutate.mock.calls[0]![0]).toEqual(["specs/public-api.md", "docs/architecture.md"]);
  });

  it("lists the attached paths under Serializes as", () => {
    renderSection();
    expect(screen.getByText("Serializes as")).toBeInTheDocument();
    expect(screen.getByTestId("skill-context-serialized")).toHaveTextContent(
      "## Project specifications - specs/public-api.md",
    );
  });
});
