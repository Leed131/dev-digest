import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ConventionCandidate, Skill } from "@devdigest/shared";
import conventionsMessages from "../../../../../../../messages/en/conventions.json";
import skillsMessages from "../../../../../../../messages/en/skills.json";
import { ToastProvider } from "../../../../../../lib/toast";

const createMutate = vi.fn();
vi.mock("../../../../../../lib/hooks/skills", () => ({
  useCreateSkill: () => ({ mutate: createMutate, isPending: false }),
}));

import { CreateSkillFromConventionsModal } from "./CreateSkillFromConventionsModal";

const conv = (over: Partial<ConventionCandidate>): ConventionCandidate => ({
  id: "c1",
  rule: "Use the shared axios instance",
  category: "api layer",
  evidence_path: "src/api/index.js",
  evidence_line: 1,
  evidence_snippet: "export { default as axios } from './axiosConfig'",
  confidence: 0.5,
  status: "accepted",
  accepted: true,
  created_at: "2026-11-28T10:00:00Z",
  ...over,
});

const onClose = vi.fn();
const onCreated = vi.fn();

function renderModal() {
  return render(
    <NextIntlClientProvider locale="en" messages={{ conventions: conventionsMessages, skills: skillsMessages }}>
      <ToastProvider>
        <CreateSkillFromConventionsModal
          conventions={[conv({}), conv({ id: "c2", rule: "Rejected one", status: "rejected", accepted: false })]}
          repoFullName="burnjohn/quick-blog"
          onClose={onClose}
          onCreated={onCreated}
        />
      </ToastProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  createMutate.mockReset();
  onClose.mockReset();
  onCreated.mockReset();
});
afterEach(cleanup);

describe("CreateSkillFromConventionsModal", () => {
  it("prefills the merged draft from accepted conventions only, Enabled off", () => {
    renderModal();
    expect(screen.getByText(/Merged from 1 accepted convention in burnjohn\/quick-blog/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("repo-conventions")).toBeInTheDocument();
    expect(screen.getByDisplayValue("1 house convention extracted from burnjohn/quick-blog")).toBeInTheDocument();
    const body = screen.getAllByRole("textbox").at(-1) as HTMLTextAreaElement;
    expect(body.value).toContain("Use the shared axios instance");
    expect(body.value).not.toContain("Rejected one");
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  });

  it("saves the edited draft as a convention skill with source extracted", () => {
    const saved = { id: "s1", name: "blog-conventions" } as Skill;
    createMutate.mockImplementation((_input, opts) => opts.onSuccess(saved));
    renderModal();
    fireEvent.change(screen.getByDisplayValue("repo-conventions"), { target: { value: "blog-conventions" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Create skill" }).at(-1)!);
    expect(createMutate.mock.calls[0]![0]).toMatchObject({
      name: "blog-conventions",
      type: "convention",
      source: "extracted",
      enabled: false,
      evidence_files: ["src/api/index.js"],
    });
    expect(onCreated).toHaveBeenCalledWith(saved);
    expect(onClose).toHaveBeenCalled();
  });

  it("Cancel closes without saving", () => {
    renderModal();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(createMutate).not.toHaveBeenCalled();
  });
});
