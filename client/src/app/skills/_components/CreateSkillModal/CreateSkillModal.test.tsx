import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Skill } from "@devdigest/shared";
import messages from "../../../../../messages/en/skills.json";
import { ToastProvider } from "../../../../lib/toast";

const createMutate = vi.fn();
vi.mock("../../../../lib/hooks/skills", () => ({
  useCreateSkill: () => ({ mutate: createMutate, isPending: false }),
}));

import { CreateSkillModal } from "./CreateSkillModal";

const onClose = vi.fn();
const onCreated = vi.fn();

function renderModal() {
  return render(
    <NextIntlClientProvider locale="en" messages={{ skills: messages }}>
      <ToastProvider>
        <CreateSkillModal onClose={onClose} onCreated={onCreated} />
      </ToastProvider>
    </NextIntlClientProvider>,
  );
}

const createButton = () => screen.getAllByRole("button", { name: "Create skill" }).at(-1)!;

beforeEach(() => {
  createMutate.mockReset();
  onClose.mockReset();
  onCreated.mockReset();
});
afterEach(cleanup);

describe("CreateSkillModal", () => {
  it("needs a name before it can be created", () => {
    renderModal();
    expect(createButton()).toBeDisabled();
  });

  it("creates a manual skill, then selects it and closes", () => {
    const saved = { id: "s9", name: "naming-rules" } as Skill;
    createMutate.mockImplementation((_input, opts) => opts.onSuccess(saved));
    renderModal();
    fireEvent.change(screen.getByPlaceholderText("pr-quality-rubric"), { target: { value: "naming-rules" } });
    fireEvent.click(createButton());
    expect(createMutate.mock.calls[0]![0]).toMatchObject({ name: "naming-rules", type: "custom", source: "manual" });
    expect(onCreated).toHaveBeenCalledWith(saved);
    expect(onClose).toHaveBeenCalled();
  });
});
