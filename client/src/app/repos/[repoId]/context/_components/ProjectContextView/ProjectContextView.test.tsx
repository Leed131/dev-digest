import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../messages/en/projectContext.json";
import { ProjectContextView } from "./ProjectContextView";

const useContextDocs = vi.fn();
const useContextDocContent = vi.fn();
vi.mock("@/lib/hooks/project-context", () => ({
  useContextDocs: (...a: unknown[]) => useContextDocs(...a),
  useContextDocContent: (...a: unknown[]) => useContextDocContent(...a),
}));
vi.mock("@/lib/repo-context", () => ({
  useActiveRepo: () => ({ repos: [{ id: "r1", full_name: "o/r", default_branch: "main" }] }),
  useRepoNotFound: () => false,
}));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/repo-not-found", () => ({ RepoNotFound: () => null }));

const DOCS = [
  { path: "specs/a.md", name: "a.md", folder: "specs", type: "specs", tokens: 1200, used_by: 3 },
  { path: "docs/b.md", name: "b.md", folder: "docs", type: "docs", tokens: 300, used_by: 1 },
];

function setup(list: unknown) {
  useContextDocs.mockReturnValue({ data: list, isLoading: false, isError: false, refetch: vi.fn() });
  useContextDocContent.mockImplementation((_r: string, path: string | null) => ({
    data: path ? { path, type: "specs", tokens: 1, content: `# Title of ${path}` } : undefined,
    isLoading: false,
    isError: false,
  }));
  render(
    <NextIntlClientProvider locale="en" messages={{ projectContext: messages }}>
      <ProjectContextView repoId="r1" />
    </NextIntlClientProvider>,
  );
}
const ok = { repo_id: "r1", ref: "main", available: true, docs: DOCS };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ProjectContextView", () => {
  it("AC-28: lists the repo documents and renders the selected one as markdown", () => {
    setup(ok);
    expect(screen.getAllByTestId("context-doc-item")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Title of specs/a.md" })).toBeTruthy();
    fireEvent.click(screen.getAllByTestId("context-doc-item")[1]!);
    expect(screen.getByRole("heading", { name: "Title of docs/b.md" })).toBeTruthy();
  });

  it("AC-28: shows the server reason when the repo tree is unavailable", () => {
    setup({ repo_id: "r1", ref: null, available: false, reason: "Repository tree unavailable", docs: [] });
    expect(screen.getByText("Repository tree unavailable")).toBeTruthy();
  });

  it("AC-29: is view-only, with a Preview label and no Edit control", () => {
    setup(ok);
    expect(screen.getByText("Preview")).toBeTruthy();
    expect(screen.queryByText("Edit")).toBeNull();
    expect(screen.queryByRole("button", { name: /edit|save|delete/i })).toBeNull();
  });

  it("AC-30: shows how many agents use the selected document", () => {
    setup(ok);
    expect(screen.getByTestId("context-used-by").textContent).toBe("Used by 3 agents");
    fireEvent.click(screen.getAllByTestId("context-doc-item")[1]!);
    expect(screen.getByTestId("context-used-by").textContent).toBe("Used by 1 agent");
  });

  it("AC-31: footer shows files and total tokens, never chunks", () => {
    setup(ok);
    const footer = screen.getByTestId("context-footer").textContent ?? "";
    expect(footer).toBe("2 files · 1,500 tokens total");
    expect(footer.toLowerCase()).not.toContain("chunk");
  });
});
