import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { SkillImportPreview } from "@devdigest/shared";
import messages from "../../../../../messages/en/skills.json";
import { ToastProvider } from "../../../../lib/toast";

const previewMutate = vi.fn();
const createMutate = vi.fn();
vi.mock("../../../../lib/hooks/skills", () => ({
  useImportPreview: () => ({ mutate: previewMutate, isPending: false }),
  useCreateSkill: () => ({ mutate: createMutate, isPending: false }),
}));

import { ImportSkillModal } from "./ImportSkillModal";
import { toBase64 } from "./helpers";

const PREVIEW: SkillImportPreview = {
  name: "flaky-tests",
  description: "Use when tests are added.",
  type: "rubric",
  body: "# Flaky tests\nFlag Date.now().",
  source_file: "flaky-tests/SKILL.md",
  ignored_files: ["flaky-tests/scripts/install.sh"],
  warnings: ["1 executable file(s) in the archive were ignored and never run: flaky-tests/scripts/install.sh"],
  tokens: 9,
};

function renderModal() {
  return render(
    <NextIntlClientProvider locale="en" messages={{ skills: messages }}>
      <ToastProvider>
        <ImportSkillModal onClose={() => {}} />
      </ToastProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  previewMutate.mockReset();
  createMutate.mockReset();
  previewMutate.mockImplementation((_input, opts) => opts.onSuccess(PREVIEW));
});
afterEach(cleanup);

async function upload() {
  const file = new File(["zip-bytes"], "flaky-tests.zip", { type: "application/zip" });
  fireEvent.change(screen.getByTestId("skill-import-input"), { target: { files: [file] } });
  await waitFor(() => expect(previewMutate).toHaveBeenCalled());
}

describe("ImportSkillModal", () => {
  it("sends the file as base64 for a preview and saves nothing yet", async () => {
    renderModal();
    await upload();
    expect(previewMutate.mock.calls[0]![0]).toEqual({ filename: "flaky-tests.zip", content_base64: btoa("zip-bytes") });
    expect(createMutate).not.toHaveBeenCalled();
    expect(screen.getByText("Preview — nothing is saved yet")).toBeInTheDocument();
  });

  it("shows ignored files, warnings and the trust notice", async () => {
    renderModal();
    await upload();
    expect(screen.getByTestId("skill-import-ignored").textContent).toContain("scripts/install.sh");
    expect(screen.getByTestId("skill-import-warnings").textContent).toContain("never run");
    expect(screen.getByText(/saved DISABLED/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("flaky-tests")).toBeInTheDocument();
  });

  it("saves only after Confirm, as an imported and disabled skill", async () => {
    renderModal();
    await upload();
    fireEvent.change(screen.getByDisplayValue("flaky-tests"), { target: { value: "flaky-test-patterns" } });
    fireEvent.click(screen.getByText("Confirm import"));
    expect(createMutate).toHaveBeenCalledTimes(1);
    expect(createMutate.mock.calls[0]![0]).toEqual({
      name: "flaky-test-patterns",
      description: PREVIEW.description,
      type: "rubric",
      body: PREVIEW.body,
      source: "imported",
      enabled: false,
    });
  });

  it("shows the server error when the file is rejected", async () => {
    const { ApiError } = await import("../../../../lib/api");
    previewMutate.mockImplementation((_i, opts) => opts.onError(new ApiError("Archive has no SKILL.md", 422)));
    renderModal();
    await upload();
    expect(screen.getByRole("alert").textContent).toBe("Archive has no SKILL.md");
  });
});

describe("toBase64", () => {
  it("encodes binary data", () => {
    const bytes = new Uint8Array([0, 255, 80, 75]);
    expect(toBase64(bytes.buffer)).toBe(btoa(String.fromCharCode(0, 255, 80, 75)));
  });
});
