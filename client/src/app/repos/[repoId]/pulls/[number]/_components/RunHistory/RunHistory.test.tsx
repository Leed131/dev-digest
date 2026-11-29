/**
 * RunHistory — the badge must reflect the review OUTCOME, not the run lifecycle.
 * Regression guard for the "green ✓ done on a run that found 5 blockers" bug:
 * a settled run is colored/labelled by its denormalized blocker/finding counts,
 * and shows the review score ring.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { FindingRecord, RunSummary } from "@devdigest/shared";
import messages from "../../../../../../../../messages/en/prReview.json";
import { RunHistory } from "./RunHistory";

afterEach(cleanup);

function run(o: Partial<RunSummary>): RunSummary {
  return {
    run_id: "run-1",
    agent_id: "a1",
    agent_name: "Security Reviewer",
    provider: "openrouter",
    model: "deepseek/deepseek-v4-flash",
    status: "done",
    error: null,
    duration_ms: 1000,
    tokens_in: 100,
    tokens_out: 50,
    findings_count: 0,
    grounding: "0/0 passed",
    ran_at: "2026-06-11T18:44:34.000Z",
    score: null,
    blockers: null,
    ...o,
  };
}

function renderRuns(runs: RunSummary[]) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
      <RunHistory runs={runs} onOpenTrace={() => {}} />
    </NextIntlClientProvider>,
  );
}

describe("RunHistory — outcome badge", () => {
  it("a done run WITH blockers reads 'rejected' (never green 'done') + shows the score ring", () => {
    renderRuns([run({ status: "done", findings_count: 5, blockers: 5, score: 0 })]);
    expect(screen.getByText("rejected")).toBeInTheDocument();
    expect(screen.queryByText("done")).not.toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument(); // CircularScore renders the number
    expect(screen.getByText(/5 blockers/)).toBeInTheDocument();
  });

  it("a clean done run reads 'approved'", () => {
    renderRuns([run({ status: "done", findings_count: 0, blockers: 0, score: 95 })]);
    expect(screen.getByText("approved")).toBeInTheDocument();
    expect(screen.getByText("95")).toBeInTheDocument();
  });

  it("a done run with non-blocking findings reads 'reviewed'", () => {
    renderRuns([run({ status: "done", findings_count: 3, blockers: 0, score: 72 })]);
    expect(screen.getByText("reviewed")).toBeInTheDocument();
    expect(screen.queryByText(/blockers/)).not.toBeInTheDocument();
  });

  it("a failed run reads 'error'", () => {
    renderRuns([run({ status: "failed", error: "boom", score: null, blockers: null })]);
    expect(screen.getByText("error")).toBeInTheDocument();
  });

  it("a running run reads 'running'", () => {
    renderRuns([run({ status: "running", score: null, blockers: null })]);
    expect(screen.getByText("running")).toBeInTheDocument();
  });
});

describe("RunHistory — run cost under the run time", () => {
  it("a done run shows total tokens and cost under the time it ran", () => {
    renderRuns([run({ status: "done", cost_usd: 0.0013, tokens_in: 8000, tokens_out: 1119 })]);
    const badge = screen.getByTestId("run-cost-badge");
    expect(badge.textContent).toBe("9,119 tok · $0.0013");
    expect(badge.previousElementSibling?.textContent).toBe(
      new Date("2026-06-11T18:44:34.000Z").toLocaleTimeString(),
    );
  });

  it("a failed or running run never shows a price", () => {
    renderRuns([
      run({ run_id: "r-failed", status: "failed", error: "quota", cost_usd: 0.5 }),
      run({ run_id: "r-running", status: "running", cost_usd: 0.5 }),
    ]);
    expect(screen.queryByTestId("run-cost-badge")).toBeNull();
  });

  it("a done run without a recorded cost shows no price (not $0.00)", () => {
    renderRuns([run({ status: "done", cost_usd: null })]);
    expect(screen.queryByTestId("run-cost-badge")).toBeNull();
    expect(screen.queryByText(/\$0\.00/)).toBeNull();
  });
});

const finding = (id: string, severity: "CRITICAL" | "WARNING" | "SUGGESTION", title: string) =>
  ({
    id, severity, title, category: "bug", file: "server/src/x.ts", start_line: 12, end_line: 13,
    rationale: `Why ${title}`, suggestion: null, confidence: 0.9, kind: "finding",
    review_id: "rev-1", accepted_at: null, dismissed_at: null,
  }) as FindingRecord;

describe("RunHistory — severity icons", () => {
  function renderWith(
    runs: RunSummary[],
    findingsByRun: Record<string, FindingRecord[]>,
    onGoToReview?: (id: string) => void,
  ) {
    return render(
      <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
        <RunHistory runs={runs} onOpenTrace={() => {}} findingsByRun={findingsByRun} onGoToReview={onGoToReview} />
      </NextIntlClientProvider>,
    );
  }

  const five = [
    finding("w1", "WARNING", "No timeout"),
    finding("c1", "CRITICAL", "SSRF"),
    finding("w2", "WARNING", "Status unchecked"),
    finding("w3", "WARNING", "N+1"),
    finding("w4", "WARNING", "No tests"),
  ];

  it("shows a colored count per non-empty severity instead of the plain text", () => {
    renderWith([run({ status: "done", findings_count: 5, blockers: 1 })], { "run-1": five });
    expect(screen.getByTestId("timeline-severity-CRITICAL")).toHaveTextContent("1");
    expect(screen.getByTestId("timeline-severity-WARNING")).toHaveTextContent("4");
    expect(screen.queryByTestId("timeline-severity-SUGGESTION")).toBeNull();
    expect(screen.getByLabelText("1 CRITICAL")).toBeInTheDocument();
    expect(screen.queryByText(/finding\(s\)/)).toBeNull();
  });

  it("hover opens a list of the run's findings, most severe first", async () => {
    renderWith([run({ status: "done", findings_count: 5 })], { "run-1": five });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.mouseEnter(screen.getByTestId("timeline-severity-WARNING").parentElement!);
    const dialog = screen.getByRole("dialog", { name: "5 findings in this run" });
    const items = within(dialog).getAllByTestId("timeline-finding");
    expect(items).toHaveLength(5);
    expect(items[0]).toHaveTextContent("SSRF");
    expect(items[0]).toHaveTextContent("server/src/x.ts:12 · 90% conf");
    fireEvent.mouseLeave(screen.getByTestId("timeline-severity-WARNING").parentElement!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("clicking an icon only pins the list; clicking a finding jumps to the run's review", () => {
    const go = vi.fn();
    renderWith([run({ status: "done", findings_count: 5 })], { "run-1": five }, go);
    fireEvent.click(screen.getByTestId("timeline-severity-CRITICAL"));
    expect(go).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "5 findings in this run" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByTestId("timeline-finding")[2]!);
    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith("run-1", "w2"); // the clicked finding (sorted: c1, w1, w2, …)
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("falls back to the text when the run's findings are unknown", () => {
    renderWith([run({ status: "done", findings_count: 2, blockers: 1 })], {});
    expect(screen.getByText(/2 finding\(s\)/)).toBeInTheDocument();
    expect(screen.queryByTestId("timeline-severity-CRITICAL")).toBeNull();
  });
});
