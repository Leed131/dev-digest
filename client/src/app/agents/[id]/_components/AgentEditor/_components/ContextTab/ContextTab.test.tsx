import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, within, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Agent, AgentContextDocs, ContextDoc } from "@devdigest/shared";
import agentsMessages from "../../../../../../../../messages/en/agents.json";
import contextMessages from "../../../../../../../../messages/en/projectContext.json";

const doc = (path: string, type: ContextDoc["type"], tokens: number): ContextDoc => ({
  path,
  name: path.slice(path.lastIndexOf("/") + 1),
  folder: path.slice(0, path.lastIndexOf("/")),
  type,
  tokens,
  used_by: 0,
});

let SAVED: AgentContextDocs;
const mutate = vi.fn();
vi.mock("../../../../../../../lib/hooks/project-context", () => ({
  useContextDocs: () => ({
    data: {
      repo_id: "r1",
      ref: "main",
      available: true,
      docs: [doc("specs/a.md", "specs", 10), doc("docs/b.md", "docs", 20)],
    },
    isLoading: false,
    isError: false,
  }),
  useContextDocContent: () => ({ data: undefined, isLoading: false, isError: false }),
  useAgentContextDocs: () => ({ data: SAVED, isLoading: false }),
  useSetAgentContextDocs: () => ({ mutate, isPending: false }),
}));
vi.mock("../../../../../../../lib/repo-context", () => ({
  useActiveRepo: () => ({
    repos: [{ id: "r1", full_name: "acme/payments-api" }],
    activeRepo: { id: "r1", full_name: "acme/payments-api" },
  }),
}));

import { ContextTab } from "./ContextTab";

const AGENT = { id: "ag1", name: "Security Reviewer" } as Agent;
const renderTab = () =>
  render(
    <NextIntlClientProvider locale="en" messages={{ agents: agentsMessages, projectContext: contextMessages }}>
      <ContextTab agent={AGENT} />
    </NextIntlClientProvider>,
  );

beforeEach(() => {
  mutate.mockReset();
  SAVED = { paths: ["specs/a.md"], inherited: [] };
});
afterEach(cleanup);

describe("Agent editor → Context tab", () => {
  it("shows the saved attachment and the count", () => {
    renderTab();
    expect(screen.getByRole("checkbox", { name: "a.md" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("checkbox", { name: "b.md" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("1 of 2 attached")).toBeInTheDocument();
  });

  it("saves the repository path, not text, when a document is toggled on", () => {
    renderTab();
    fireEvent.click(screen.getByRole("checkbox", { name: "b.md" }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0]![0]).toEqual(["specs/a.md", "docs/b.md"]);
    // optimistic: the box is already ticked
    expect(screen.getByRole("checkbox", { name: "b.md" })).toHaveAttribute("aria-checked", "true");
  });

  it("reverts the optimistic state when the save fails", async () => {
    mutate.mockImplementation((_paths: string[], opts: { onError: () => void }) => opts.onError());
    renderTab();
    fireEvent.click(screen.getByRole("checkbox", { name: "b.md" }));
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: "b.md" })).toHaveAttribute("aria-checked", "false"),
    );
  });

  it("shows documents inherited from skills as read-only", () => {
    SAVED = { paths: [], inherited: [{ path: "docs/b.md", skill_id: "s1", skill_name: "pr-quality-rubric" }] };
    renderTab();
    const box = within(screen.getByTestId("context-inherited"));
    expect(box.getByText("docs/b.md")).toBeInTheDocument();
    expect(box.getByText("via pr-quality-rubric")).toBeInTheDocument();
  });

  it("shows the token total of the attached set", () => {
    SAVED = { paths: ["specs/a.md", "docs/b.md"], inherited: [] };
    renderTab();
    expect(screen.getByTestId("context-total-tokens")).toHaveTextContent("≈ 30 tokens");
  });
});
