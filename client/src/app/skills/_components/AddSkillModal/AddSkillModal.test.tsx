import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/en/skills.json";
import { ToastProvider } from "../../../../lib/toast";

vi.mock("../../../../lib/hooks/skills", () => ({
  useCreateSkill: () => ({ mutate: vi.fn(), isPending: false }),
  useImportPreview: () => ({ mutate: vi.fn(), isPending: false }),
  useImportUrlPreview: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { AddSkillModal } from "./AddSkillModal";

afterEach(cleanup);

function renderModal(initialTab?: "create" | "file" | "url") {
  return render(
    <NextIntlClientProvider locale="en" messages={{ skills: messages }}>
      <ToastProvider>
        <AddSkillModal initialTab={initialTab} onClose={() => {}} />
      </ToastProvider>
    </NextIntlClientProvider>,
  );
}

describe("AddSkillModal", () => {
  it("is one dialog with Create / From file / Import from URL tabs, Create first", () => {
    renderModal();
    expect(screen.getByText("Add skill")).toBeInTheDocument();
    for (const name of ["Create", "From file", "Import from URL"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.getByPlaceholderText("pr-quality-rubric")).toBeInTheDocument();
  });

  it("switches tabs: From file shows the drop zone, Import from URL the URL field", () => {
    renderModal();
    fireEvent.click(screen.getByRole("button", { name: "From file" }));
    expect(screen.getByTestId("skill-import-input")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Import from URL" }));
    expect(screen.getByLabelText("URL (https:// only)")).toBeInTheDocument();
    expect(screen.queryByTestId("skill-import-input")).not.toBeInTheDocument();
  });

  it("opens on the tab the menu picked", () => {
    renderModal("url");
    expect(screen.getByLabelText("URL (https:// only)")).toBeInTheDocument();
  });
});
