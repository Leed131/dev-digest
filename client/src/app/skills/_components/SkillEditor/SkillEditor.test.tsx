import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Skill } from "@devdigest/shared";
import messages from "../../../../../messages/en/skills.json";
import { ToastProvider } from "../../../../lib/toast";

const updateMutate = vi.fn();
vi.mock("../../../../lib/hooks/skills", () => ({
  useUpdateSkill: () => ({ mutate: updateMutate, isPending: false }),
  useDeleteSkill: () => ({ mutate: vi.fn(), isPending: false }),
  useSkillVersions: () => ({ data: [], isLoading: false, isError: false }),
  useRestoreSkillVersion: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { SkillEditor } from "./SkillEditor";

const SKILL: Skill = {
  id: "s1",
  name: "test-coverage-gaps",
  description: "Use on every PR.",
  type: "rubric",
  source: "manual",
  body: "# Coverage\nFlag untested branches.",
  enabled: true,
  version: 3,
  agents_count: 1,
};

const renderEditor = (skill = SKILL) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ skills: messages }}>
      <ToastProvider>
        <SkillEditor skill={skill} />
      </ToastProvider>
    </NextIntlClientProvider>,
  );

beforeEach(() => updateMutate.mockReset());
afterEach(cleanup);

describe("SkillEditor", () => {
  it("shows the config form with the directive-description hint", () => {
    renderEditor();
    expect(screen.getByDisplayValue("test-coverage-gaps")).toBeInTheDocument();
    expect(screen.getByText(/The description is the skill's interface/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByText("Saving a changed body creates a new immutable version.")).toBeInTheDocument();
  });

  it("saving sends only the changed fields and announces the next version", () => {
    renderEditor();
    fireEvent.change(screen.getByDisplayValue(/Flag untested branches/), { target: { value: "# Coverage v4" } });
    expect(screen.getByText("Saving a changed body creates v4")).toBeInTheDocument();
    expect(screen.getByText("unsaved")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(updateMutate.mock.calls[0]![0]).toEqual({ id: "s1", patch: { body: "# Coverage v4" } });
  });

  it("preview renders the markdown body", () => {
    renderEditor();
    fireEvent.click(screen.getByText("Preview"));
    expect(screen.getByRole("heading", { name: "Coverage" })).toBeInTheDocument();
  });

  it("warns that an imported skill is someone else's instructions", () => {
    renderEditor({ ...SKILL, source: "imported", enabled: false });
    expect(screen.getByText(/someone else's instructions/)).toBeInTheDocument();
  });
});
