import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../../messages/en/prReview.json";

const mutateAsync = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("../../../../../../../lib/hooks/agents", () => ({
  useAgents: () => ({
    data: [
      { id: "a1", name: "Security", model: "gpt-4.1", enabled: true },
      { id: "a2", name: "General Reviewer", model: "deepseek-v4-flash", enabled: true },
      { id: "a3", name: "Old one", model: "gpt-4o", enabled: false },
    ],
  }),
}));
vi.mock("../../../../../../../lib/hooks/reviews", () => ({
  useRunReview: () => ({ mutateAsync, isPending: false }),
  usePrReviews: () => ({
    data: [
      { kind: "review", agent_id: "a2", cost_usd: 0.0002 },
      { kind: "review", agent_id: "a2", cost_usd: 0.0004 },
      { kind: "review", agent_id: "a1", cost_usd: null },
    ],
  }),
}));

import { RunReviewDropdown } from "./RunReviewDropdown";

beforeEach(() => {
  mutateAsync.mockReset();
  mutateAsync.mockImplementation(async ({ agentId, all }: { agentId?: string; all?: boolean }) => ({
    pr_id: "pr1",
    runs: all ? [{ run_id: "r-all" }] : [{ run_id: `r-${agentId}` }],
    reviews: [],
  }));
});
afterEach(cleanup);

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
      {ui}
    </NextIntlClientProvider>,
  );
}

function open() {
  fireEvent.click(screen.getByText("Run Review"));
}

const box = (name: string) => screen.getByRole("menuitemcheckbox", { name: new RegExp(name) });

describe("RunReviewDropdown", () => {
  it("renders the trigger label", () => {
    renderWithIntl(<RunReviewDropdown prId="pr1" />);
    expect(screen.getByText("Run Review")).toBeInTheDocument();
  });

  it("lists every agent with a checkbox and keeps the menu open while toggling", () => {
    renderWithIntl(<RunReviewDropdown prId="pr1" />);
    open();
    expect(screen.getByText("Pick agents to run")).toBeInTheDocument();
    expect(box("Security")).toHaveAttribute("aria-checked", "false");
    fireEvent.click(box("Security"));
    expect(box("Security")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Run 1 agent")).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("shows the average past cost per agent and the estimate for the selection", () => {
    renderWithIntl(<RunReviewDropdown prId="pr1" />);
    open();
    // General Reviewer: avg of 0.0002 and 0.0004; Security has no priced run → model.
    expect(box("General Reviewer")).toHaveTextContent("~$0.0003");
    expect(box("Security")).toHaveTextContent("gpt-4.1");
    expect(box("Old one")).toHaveTextContent("gpt-4o · disabled");
    fireEvent.click(box("General Reviewer"));
    fireEvent.click(box("Security"));
    expect(screen.getByText("Run 2 agents").parentElement).toHaveTextContent("~$0.0003");
  });

  it("Select all checks every agent; clicking it again clears", () => {
    renderWithIntl(<RunReviewDropdown prId="pr1" />);
    open();
    fireEvent.click(box("Select all"));
    expect(screen.getByText("Run 3 agents")).toBeInTheDocument();
    expect(box("Old one")).toHaveAttribute("aria-checked", "true");
    fireEvent.click(box("Select all"));
    expect(box("Security")).toHaveAttribute("aria-checked", "false");
  });

  it("the run button is disabled with nothing selected", () => {
    renderWithIntl(<RunReviewDropdown prId="pr1" />);
    open();
    const btn = screen.getByText("Run selected agents").closest("button")!;
    expect(btn).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(btn);
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("runs only the selected agents, one request each, and reports all run ids", async () => {
    const onRunsStarted = vi.fn();
    renderWithIntl(<RunReviewDropdown prId="pr1" onRunsStarted={onRunsStarted} />);
    open();
    fireEvent.click(box("Security"));
    fireEvent.click(box("Old one"));
    fireEvent.click(screen.getByText("Run 2 agents"));
    await waitFor(() => expect(onRunsStarted).toHaveBeenCalledWith(["r-a1", "r-a3"]));
    expect(mutateAsync).toHaveBeenCalledTimes(2);
    expect(mutateAsync).toHaveBeenCalledWith({ prId: "pr1", agentId: "a1" });
    expect(mutateAsync).toHaveBeenCalledWith({ prId: "pr1", agentId: "a3" });
  });

  it("Run all enabled agents still sends a single {all:true} request", async () => {
    const onRunsStarted = vi.fn();
    renderWithIntl(<RunReviewDropdown prId="pr1" onRunsStarted={onRunsStarted} />);
    open();
    fireEvent.click(screen.getByText("Run all enabled agents"));
    await waitFor(() => expect(onRunsStarted).toHaveBeenCalledWith(["r-all"]));
    expect(mutateAsync).toHaveBeenCalledWith({ prId: "pr1", all: true });
  });
});
