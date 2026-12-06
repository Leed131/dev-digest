/* PrBriefBlock — states (empty, generating, error, stale, missing), banner from
   the latest review, cost chip, no model call on mount, Generate wiring. */
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { PrBriefRecord, ReviewRecord } from "@devdigest/shared";
import brief from "../../../../../../../../../../messages/en/brief.json";
import prReview from "../../../../../../../../../../messages/en/prReview.json";
import runs from "../../../../../../../../../../messages/en/runs.json";

const generate = vi.fn();
const briefState: { data: PrBriefRecord | null | undefined; isLoading: boolean } = { data: null, isLoading: false };
const genState: { isPending: boolean; isError: boolean; error: unknown } = { isPending: false, isError: false, error: null };

vi.mock("@/lib/hooks/brief", () => ({
  usePrBrief: () => briefState,
  useGenerateBrief: () => ({ mutate: generate, ...genState }),
}));

import { PrBriefBlock } from "./PrBriefBlock";

const record: PrBriefRecord = {
  pr_id: "pr-1",
  summary: "Adds a rate limiter to the public API.",
  risks: [
    {
      kind: "security",
      title: "Auth surface touched",
      explanation: "Trusts a header now.",
      severity: "high",
      file_refs: [{ file: "src/a.ts", start_line: 12, end_line: 18 }],
    },
  ],
  review_focus: [{ file: "src/a.ts", line: 12, reason: "key committed" }],
  intent: null,
  blast: null,
  missing: [],
  version: 1,
  head_sha: "abc123",
  generated_at: "2026-12-05T10:00:00Z",
  model: "m",
  provider: "p",
  tokens_in: 8200,
  tokens_out: 1300,
  cost_usd: 0.0123,
  input_tokens: 7000,
  stale: false,
};

const review = {
  id: "r1",
  agent_id: "a1",
  agent_name: "Reviewer",
  verdict: "request_changes",
  summary: "Two blockers before merge.",
  score: 61,
  cost_usd: 0.5,
  tokens_in: 100,
  tokens_out: 50,
  created_at: "2026-12-05T10:00:00Z",
  findings: [
    { id: "f1", severity: "CRITICAL", dismissed_at: null },
    { id: "f2", severity: "WARNING", dismissed_at: null },
  ],
} as unknown as ReviewRecord;

const pr = { files: [{ path: "src/a.ts", additions: 1, deletions: 0, patch: null }] };

function renderBlock(reviews: ReviewRecord[] = [], onOpenFile = vi.fn()) {
  render(
    <NextIntlClientProvider locale="en" messages={{ brief, prReview, runs }}>
      <PrBriefBlock
        prId="pr-1"
        pr={pr}
        reviews={reviews}
        repoFullName="acme/app"
        headSha="abc123"
        onOpenFile={onOpenFile}
        intent={<div>INTENT-SLOT</div>}
        blast={<div>BLAST-SLOT</div>}
      />
    </NextIntlClientProvider>,
  );
  return onOpenFile;
}

beforeEach(() => {
  briefState.data = null;
  briefState.isLoading = false;
  genState.isPending = false;
  genState.isError = false;
  genState.error = null;
  generate.mockReset();
});
afterEach(cleanup);

describe("PrBriefBlock", () => {
  it("AC-2: with no brief it shows Generate and makes no model call on mount", () => {
    renderBlock();
    expect(screen.getByText("PR brief")).toBeInTheDocument();
    expect(screen.getByTestId("brief-empty")).toBeInTheDocument();
    expect(generate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Generate brief" }));
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("AC-1: Intent and Blast radius slots stay; there is no heuristic risk badge", () => {
    renderBlock();
    expect(screen.getByText("INTENT-SLOT")).toBeInTheDocument();
    expect(screen.getByText("BLAST-SLOT")).toBeInTheDocument();
    expect(screen.queryByText("Risk not assessed")).not.toBeInTheDocument();
  });

  it("AC-36: shows a skeleton while loading and while generating", () => {
    genState.isPending = true;
    renderBlock();
    expect(screen.getByTestId("brief-skeleton")).toHaveAttribute("role", "status");
    expect(screen.queryByTestId("brief-empty")).not.toBeInTheDocument();
    cleanup();
    genState.isPending = false;
    briefState.isLoading = true;
    renderBlock();
    expect(screen.getByTestId("brief-skeleton")).toBeInTheDocument();
  });

  it("AC-4: renders the summary, risk areas and review focus of the stored brief", () => {
    briefState.data = record;
    renderBlock();
    expect(screen.getByText("Adds a rate limiter to the public API.")).toBeInTheDocument();
    expect(screen.getByText("Auth surface touched")).toBeInTheDocument();
    expect(screen.getByTestId("brief-focus")).toBeInTheDocument();
    expect(screen.queryByTestId("brief-missing")).not.toBeInTheDocument();
  });

  it("AC-4: lists what the brief was generated without, with reasons", () => {
    briefState.data = {
      ...record,
      missing: [
        { item: "intent", reason: "not_detected" },
        { item: "specs", reason: "none_attached" },
      ],
    };
    renderBlock();
    expect(screen.getByTestId("brief-missing")).toHaveTextContent(
      "Generated without: Intent — not detected, Specs — none attached",
    );
  });

  it("an unrecognised missing reason falls back to a generic label", () => {
    briefState.data = { ...record, missing: [{ item: "blast", reason: "some_new_reason" }] };
    renderBlock();
    expect(screen.getByTestId("brief-missing")).toHaveTextContent("Blast radius — not available");
  });

  it("AC-31: the banner shows the latest review (verdict, findings, blockers, score) with the brief's summary", () => {
    briefState.data = record;
    renderBlock([review]);
    expect(screen.getByText("Request changes")).toBeInTheDocument();
    expect(screen.getByText(/2 findings/)).toHaveTextContent("1 blocker");
    expect(within(screen.getByTestId("brief-summary")).getByText(record.summary)).toBeInTheDocument();
    expect(screen.queryByText("Two blockers before merge.")).not.toBeInTheDocument();
    expect(screen.getByText("61")).toBeInTheDocument();
  });

  it("AC-31: without a brief the banner shows the review summary and an inline Generate", () => {
    briefState.data = null;
    renderBlock([review]);
    expect(screen.getByText("Two blockers before merge.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Generate/ })).toBeInTheDocument();
  });

  it("AC-32: the banner is hidden without a review", () => {
    briefState.data = record;
    renderBlock([]);
    expect(screen.queryByText("PR score")).not.toBeInTheDocument();
    expect(screen.queryByText("Request changes")).not.toBeInTheDocument();
  });

  it("AC-13: the refresh icon generates the brief (no intent call)", () => {
    briefState.data = record;
    renderBlock();
    fireEvent.click(screen.getByRole("button", { name: "Regenerate the brief" }));
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("AC-24: a stale brief shows a notice and Regenerate; nothing is generated automatically", () => {
    briefState.data = { ...record, stale: true };
    renderBlock();
    const notice = screen.getByTestId("brief-stale");
    expect(notice).toHaveTextContent("The PR changed since this brief was generated.");
    expect(generate).not.toHaveBeenCalled();
    fireEvent.click(within(notice).getByRole("button", { name: "Regenerate" }));
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("AC-19: an error shows the reason and Try again while the previous brief stays visible", () => {
    briefState.data = record;
    genState.isError = true;
    genState.error = Object.assign(new Error("x"), { details: { reason: "llm_timeout" } });
    renderBlock();
    expect(screen.getByTestId("brief-error")).toHaveTextContent("The model did not answer in time.");
    expect(screen.getByText("Adds a rate limiter to the public API.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("AC-19: an unknown error reason falls back to a generic message", () => {
    genState.isError = true;
    genState.error = new Error("boom");
    renderBlock();
    expect(screen.getByTestId("brief-error")).toHaveTextContent("Could not generate the brief.");
    expect(screen.getByTestId("brief-empty")).toBeInTheDocument();
  });

  it("AC-39: the cost chip shows the brief's own cost and tokens, not the review's", () => {
    briefState.data = record;
    renderBlock([review]);
    const chip = within(screen.getByTestId("brief-cost")).getByTestId("run-cost-badge");
    expect(chip).toHaveTextContent("$0.012");
    expect(chip).toHaveTextContent("8.2K→1.3K");
  });

  it("AC-39: an unknown cost renders a dash, never $0.00", () => {
    briefState.data = { ...record, cost_usd: null };
    renderBlock();
    const foot = screen.getByTestId("brief-cost");
    expect(foot).toHaveTextContent("—");
    expect(foot).not.toHaveTextContent("$0");
  });

  it("AC-9: risk and focus clicks call onOpenFile with the path and line", () => {
    briefState.data = record;
    const onOpenFile = renderBlock();
    fireEvent.click(screen.getByText("src/a.ts:12-18"));
    expect(onOpenFile).toHaveBeenLastCalledWith("src/a.ts", 12);
    fireEvent.click(screen.getByRole("button", { name: "Open src/a.ts line 12 in Files changed" }));
    expect(onOpenFile).toHaveBeenLastCalledWith("src/a.ts", 12);
  });

  it("AC-37: every translation key used by the block exists in brief.json", () => {
    const keys = [
      "title", "generate", "generateHint", "generating", "regenerate", "refresh", "retry", "stale",
      "cost.title", "cost.aria", "cost.unknown", "missing.prefix", "missing.item.intent",
      "missing.item.blast", "missing.item.specs", "risks.title", "risks.none", "risks.severity.high",
      "risks.severity.medium", "risks.severity.low", "focus.title", "focus.open", "notInDiff.text",
      "notInDiff.github", "error.no_changed_files", "error.llm_timeout", "error.llm_invalid_output",
      "error.llm_error", "error.unknown",
    ];
    const get = (path: string) => path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], brief);
    for (const k of keys) expect(typeof get(k), k).toBe("string");
  });
});
