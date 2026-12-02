/**
 * OverviewTab — PR brief (risk badge, headline, explanation, review status),
 * the Intent section with its empty state, the Blast radius card;
 * the raw PR description is not shown.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { PrIntentRecord, ReviewRecord } from "@devdigest/shared";
import prReview from "../../../../../../../../messages/en/prReview.json";
import blast from "../../../../../../../../messages/en/blast.json";

const detect = vi.fn();
const intentState: { data: PrIntentRecord | null } = { data: null };

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("../../../../../../../lib/hooks/agents", () => ({ useAgents: () => ({ data: [] }) }));
vi.mock("../../../../../../../lib/hooks/intent", () => ({
  usePrIntent: () => ({ data: intentState.data, isLoading: false }),
  useDetectIntent: () => ({ mutate: detect, isPending: false, isError: false }),
}));
vi.mock("../../../../../../../lib/hooks/blast", () => ({
  usePrHistory: () => ({ data: { history: [] } }),
  useBlastRadius: () => ({
    data: {
      changed_symbols: [
        { name: "loadConfig", file: "src/config.ts", kind: "function" },
        { name: "unused", file: "src/config.ts", kind: "function" },
      ],
      downstream: [
        {
          symbol: "loadConfig",
          callers: [{ name: "boot", file: "src/server.ts", line: 10 }],
          endpoints_affected: ["GET /health"],
          crons_affected: [],
        },
      ],
      summary: "x",
      degraded: false,
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("../../../../../../../lib/hooks/repo-intel", () => ({
  useResyncRepoIntel: () => ({ mutate: vi.fn(), isPending: false }),
  useRepoIntelStatus: () => ({ data: undefined }),
}));
vi.mock("../../../../../../../lib/hooks/reviews", () => ({
  useRunReview: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePrReviews: () => ({ data: [] }),
  useSmartDiff: () => ({
    data: {
      groups: [
        { role: "core", files: [{ path: "src/a.ts" }] },
        { role: "boilerplate", files: [{ path: "pnpm-lock.yaml" }] },
      ],
      split_suggestion: { too_big: false, total_lines: 12, proposed_splits: [] },
    },
  }),
}));

import { OverviewTab } from "./OverviewTab";

afterEach(() => {
  cleanup();
  intentState.data = null;
  detect.mockReset();
});

const pr = {
  title: "Configurable LLM timeouts",
  body: "PR body text",
  status: "open" as const,
  files: [
    { path: "src/a.ts", additions: 10, deletions: 1, patch: null },
    { path: "pnpm-lock.yaml", additions: 1, deletions: 0, patch: null },
  ],
};

function renderTab(reviews: ReviewRecord[] = []) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview, blast }}>
      <OverviewTab prId="pr-1" repoId="repo-1" repoFullName="acme/app" headSha="abc123" pr={pr} reviews={reviews} />
    </NextIntlClientProvider>,
  );
}

describe("OverviewTab", () => {
  it("before a review: no risk claimed, title as headline, shape of the change, Run Review", () => {
    renderTab();
    expect(screen.getByText("PR brief")).toBeInTheDocument();
    expect(screen.getByText("Risk not assessed")).toBeInTheDocument();
    expect(screen.getByText("Configurable LLM timeouts")).toBeInTheDocument();
    expect(screen.getByText("2 files changed (+11 −1): 1 Core logic, 1 Boilerplate.")).toBeInTheDocument();
    expect(screen.getByText("Review not run yet")).toBeInTheDocument();
    expect(screen.getByText("Run Review")).toBeInTheDocument();
    expect(screen.queryByText("PR body text")).not.toBeInTheDocument();
    // Four areas as in the design: brief, intent | blast radius, description.
    expect(screen.getByText("Blast radius")).toBeInTheDocument();
    expect(screen.getByTestId("blast-card")).toBeInTheDocument();
    expect(screen.getByTestId("blast-stat-symbols")).toHaveTextContent("2");
    expect(screen.getByTestId("blast-stat-callers")).toHaveTextContent("1");
    expect(screen.getByTestId("blast-stat-endpoints")).toHaveTextContent("1");
  });

  it("shows the intent empty state; Run Intent and refresh both detect the intent", () => {
    renderTab();
    expect(screen.getByText("Intent not yet analysed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Run Intent/ }));
    fireEvent.click(screen.getByRole("button", { name: "Refresh the brief (re-detect intent)" }));
    expect(detect).toHaveBeenCalledTimes(2);
  });

  it("after a review: risk from the worst active finding, intent summary as headline, review summary", () => {
    intentState.data = {
      pr_id: "pr-1",
      head_sha: "abc",
      summary: "Make LLM timeouts configurable via env. It is a demo PR.",
      in_scope: [],
      out_of_scope: [],
      confidence: 0.8,
      sources: [],
      missing_context: [],
      model: null,
      provider: null,
      cost_usd: null,
      is_stale: false,
      created_at: "2026-11-29T10:00:00Z",
    };
    const review = {
      id: "r1",
      agent_id: "a1",
      created_at: "2026-11-29T10:00:00Z",
      summary: "Invalid durations silently disable the timeout.",
      findings: [
        { id: "f1", severity: "CRITICAL", dismissed_at: null },
        { id: "f2", severity: "WARNING", dismissed_at: null },
      ],
    } as unknown as ReviewRecord;
    renderTab([review]);
    expect(screen.getByText("High Risk")).toBeInTheDocument();
    // The brief headline is the first sentence only; the intent card keeps the full text.
    expect(screen.getByText("Make LLM timeouts configurable via env.")).toBeInTheDocument();
    expect(screen.getByText("Make LLM timeouts configurable via env. It is a demo PR.")).toBeInTheDocument();
    expect(screen.getByText("Invalid durations silently disable the timeout.")).toBeInTheDocument();
    expect(screen.getByText("Reviewed · 2 open findings")).toBeInTheDocument();
  });
});
