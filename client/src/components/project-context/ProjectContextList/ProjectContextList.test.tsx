import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ContextDoc } from "@devdigest/shared";
import messages from "../../../../messages/en/projectContext.json";

const doc = (path: string, type: ContextDoc["type"], tokens: number, used_by = 0): ContextDoc => ({
  path,
  name: path.slice(path.lastIndexOf("/") + 1),
  folder: path.slice(0, path.lastIndexOf("/")),
  type,
  tokens,
  used_by,
});

let LIST: { available: boolean; reason?: string; docs: ContextDoc[] };
vi.mock("../../../lib/hooks/project-context", () => ({
  useContextDocs: () => ({ data: { repo_id: "r1", ref: "main", ...LIST }, isLoading: false, isError: false }),
  useContextDocContent: (_repo: string, path: string | null) => ({
    data: path ? { path, type: "specs", tokens: 12, content: "# Invariant\n\nThe api module must not import db." } : undefined,
    isLoading: false,
    isError: false,
  }),
}));

import { ProjectContextList } from "./ProjectContextList";

const onChange = vi.fn();
function renderList(paths: string[], extra: Partial<React.ComponentProps<typeof ProjectContextList>> = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ projectContext: messages }}>
      <ProjectContextList repoId="r1" paths={paths} onChange={onChange} variant="agent" {...extra} />
    </NextIntlClientProvider>,
  );
}
const rowPaths = () =>
  screen.getAllByTestId(/^context-row-/).map((r) => r.getAttribute("data-testid")!.replace("context-row-", ""));

beforeEach(() => {
  onChange.mockReset();
  LIST = {
    available: true,
    docs: [
      doc("specs/security-baseline.md", "specs", 100, 2),
      doc("specs/public-api.md", "specs", 200, 1),
      doc("docs/architecture.md", "docs", 40),
      doc("insights/perf-budget.md", "insights", 7),
    ],
  };
});
afterEach(cleanup);

describe("ProjectContextList", () => {
  it("shows path, folder, type and size per document and the attached count", () => {
    renderList(["specs/public-api.md"]);
    const row = within(screen.getByTestId("context-row-docs/architecture.md"));
    expect(row.getByText("architecture.md")).toBeInTheDocument();
    expect(row.getByText("docs/")).toBeInTheDocument();
    expect(row.getByText("docs", { selector: "span:not(.mono)" })).toBeInTheDocument();
    expect(row.getByText("~40 tok")).toBeInTheDocument();
    expect(screen.getByText("1 of 4 attached")).toBeInTheDocument();
  });

  it("lists attached documents first, in the saved order", () => {
    renderList(["specs/public-api.md", "specs/security-baseline.md"]);
    expect(rowPaths()).toEqual([
      "specs/public-api.md",
      "specs/security-baseline.md",
      "docs/architecture.md",
      "insights/perf-budget.md",
    ]);
  });

  it("filters by path text", () => {
    renderList([]);
    fireEvent.change(screen.getByPlaceholderText("Filter documents…"), { target: { value: "insights" } });
    expect(rowPaths()).toEqual(["insights/perf-budget.md"]);
    fireEvent.change(screen.getByPlaceholderText("Filter documents…"), { target: { value: "zzz" } });
    expect(screen.getByText("No documents match “zzz”.")).toBeInTheDocument();
  });

  it("attaching a document reports the whole ordered set with the new path last", () => {
    renderList(["specs/public-api.md"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "architecture.md" }));
    expect(onChange).toHaveBeenCalledWith(["specs/public-api.md", "docs/architecture.md"]);
  });

  it("detaching removes only that path", () => {
    renderList(["specs/public-api.md", "docs/architecture.md"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "public-api.md" }));
    expect(onChange).toHaveBeenCalledWith(["docs/architecture.md"]);
  });

  it("reorders attached documents with the move buttons", () => {
    renderList(["specs/public-api.md", "docs/architecture.md"]);
    fireEvent.click(screen.getByRole("button", { name: "Move architecture.md up" }));
    expect(onChange).toHaveBeenCalledWith(["docs/architecture.md", "specs/public-api.md"]);
    expect(screen.getByRole("button", { name: "Move public-api.md up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move architecture.md down" })).toBeDisabled();
  });

  it("shows how many agents use each document", () => {
    renderList([]);
    expect(screen.getByTestId("used-by-specs/security-baseline.md")).toHaveTextContent("2 agents");
    expect(screen.getByTestId("used-by-specs/public-api.md")).toHaveTextContent("1 agent");
  });

  it("shows the token total of the attached set", () => {
    renderList(["specs/security-baseline.md", "specs/public-api.md"]);
    expect(screen.getByTestId("context-total-tokens")).toHaveTextContent("≈ 300 tokens");
  });

  it("opens a markdown preview", () => {
    renderList([]);
    fireEvent.click(screen.getByRole("button", { name: "Preview public-api.md" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Invariant" })).toBeInTheDocument();
    expect(within(dialog).getByText("12 tokens", { exact: false })).toBeInTheDocument();
  });

  it("shows inherited documents read-only with their skill", () => {
    renderList([], { inherited: [{ path: "specs/public-api.md", skill_id: "s1", skill_name: "pr-quality-rubric" }] });
    const box = within(screen.getByTestId("context-inherited"));
    expect(box.getByText("specs/public-api.md")).toBeInTheDocument();
    expect(box.getByText("via pr-quality-rubric")).toBeInTheDocument();
    expect(box.queryByRole("checkbox")).toBeNull();
  });

  it("flags an attached path that is gone from the repository", () => {
    renderList(["specs/deleted.md"]);
    expect(screen.getByText("not found in repo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Preview deleted.md" })).toBeDisabled();
  });

  it("explains when the document tree cannot be read", () => {
    LIST = { available: false, reason: "No clone yet", docs: [] };
    renderList([]);
    expect(screen.getByText("Project documents are not available for this repository.")).toBeInTheDocument();
    expect(screen.getByText("No clone yet")).toBeInTheDocument();
  });
});
