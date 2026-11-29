import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { SkillImportPreview } from "@devdigest/shared";
import messages from "../../../../../messages/en/skills.json";
import { ToastProvider } from "../../../../lib/toast";

const previewMutate = vi.fn();
const urlMutate = vi.fn();
const createMutate = vi.fn();
vi.mock("../../../../lib/hooks/skills", () => ({
  useImportPreview: () => ({ mutate: previewMutate, isPending: false }),
  useImportUrlPreview: () => ({ mutate: urlMutate, isPending: false }),
  useCreateSkill: () => ({ mutate: createMutate, isPending: false }),
}));

import { ImportSkillPanel } from "./ImportSkillPanel";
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

function renderModal(mode: "file" | "url" = "file") {
  return render(
    <NextIntlClientProvider locale="en" messages={{ skills: messages }}>
      <ToastProvider>
        <ImportSkillPanel mode={mode} onClose={() => {}} />
      </ToastProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  previewMutate.mockReset();
  urlMutate.mockReset();
  createMutate.mockReset();
  previewMutate.mockImplementation((_input, opts) => opts.onSuccess(PREVIEW));
  urlMutate.mockImplementation((_input, opts) => opts.onSuccess(PREVIEW));
});
afterEach(cleanup);

function pick() {
  const file = new File(["zip-bytes"], "flaky-tests.zip", { type: "application/zip" });
  fireEvent.change(screen.getByTestId("skill-import-input"), { target: { files: [file] } });
}

async function upload() {
  pick();
  fireEvent.click(screen.getByRole("button", { name: "Import skill" }));
  await waitFor(() => expect(previewMutate).toHaveBeenCalled());
}

describe("ImportSkillPanel (from file)", () => {
  it("needs a file before Import skill; picking one shows its name and sends nothing yet", () => {
    renderModal();
    expect(screen.getByRole("button", { name: "Import skill" })).toBeDisabled();
    pick();
    expect(screen.getByTestId("skill-import-file").textContent).toBe("flaky-tests.zip");
    expect(previewMutate).not.toHaveBeenCalled();
  });

  it("applies the optional name and type to the preview draft", async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText("Skill name"), { target: { value: "my-flaky" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "security" } });
    await upload();
    expect(screen.getByDisplayValue("my-flaky")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Confirm import"));
    expect(createMutate.mock.calls[0]![0]).toMatchObject({ name: "my-flaky", type: "security" });
  });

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

describe("ImportSkillPanel (from URL)", () => {
  const fetchUrl = (url: string) => {
    fireEvent.change(screen.getByLabelText("URL (https:// only)"), { target: { value: url } });
    fireEvent.click(screen.getByRole("button", { name: "Import from URL" }));
  };

  it("fetches the URL server-side for a preview, then saves it disabled as imported_url", () => {
    renderModal("url");
    expect(screen.getByRole("button", { name: "Import from URL" })).toBeDisabled();
    expect(screen.getByLabelText("Skill name")).toBeInTheDocument();
    fetchUrl("  https://github.com/acme/s/blob/main/SKILL.md ");
    expect(urlMutate.mock.calls[0]![0]).toEqual({ url: "https://github.com/acme/s/blob/main/SKILL.md" });
    expect(createMutate).not.toHaveBeenCalled();
    expect(screen.getByText("Preview — nothing is saved yet")).toBeInTheDocument();
    expect(screen.getByText(/saved DISABLED/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Confirm import"));
    expect(createMutate.mock.calls[0]![0]).toMatchObject({ source: "imported_url", enabled: false, name: "flaky-tests" });
  });

  it("shows the server error when the URL is refused", async () => {
    const { ApiError } = await import("../../../../lib/api");
    urlMutate.mockImplementation((_i, opts) => opts.onError(new ApiError("Only https:// URLs can be imported", 422)));
    renderModal("url");
    fetchUrl("http://example.com/a.md");
    expect(screen.getByRole("alert").textContent).toBe("Only https:// URLs can be imported");
  });
});

describe("toBase64", () => {
  it("encodes binary data", () => {
    const bytes = new Uint8Array([0, 255, 80, 75]);
    expect(toBase64(bytes.buffer)).toBe(btoa(String.fromCharCode(0, 255, 80, 75)));
  });
});
