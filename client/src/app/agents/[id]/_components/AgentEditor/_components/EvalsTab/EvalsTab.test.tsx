/* EvalsTab.test.tsx — agent Evals tab: case list with last results, run
   history, and "compare two runs" (enabled only with exactly two selected). */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import React from "react";
import type { Agent, EvalCaseListItem, EvalRunSummary } from "@devdigest/shared";

vi.mock("next-intl", () => ({
  useTranslations: () => (k: string, p?: Record<string, unknown>) => (p ? `${k}:${JSON.stringify(p)}` : k),
}));
vi.mock("next/link", () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));

const run = (id: string, v: number, recall: number): EvalRunSummary => ({
  id,
  agent_id: "a1",
  agent_name: "Security Reviewer",
  scope: "suite",
  status: "succeeded",
  started_at: `2026-12-1${v}T10:00:00Z`,
  finished_at: `2026-12-1${v}T10:01:00Z`,
  dataset_version: "abcd1234",
  prompt_version: v,
  provider: "openrouter",
  model: "m",
  metrics: { recall, precision: 1, grounding_pass_rate: 1, invalid_citations: 0, cases_passed: 1, cases_total: 2 },
  cost_usd: 0.001,
  tokens_in: 1,
  tokens_out: 1,
  duration_ms: 1,
  trials: 1,
  error: null,
});

const cases: EvalCaseListItem[] = [
  {
    id: "c1",
    owner_kind: "agent",
    owner_id: "a1",
    name: "stripe-key-leak",
    status: "active",
    input_diff: "d",
    expectations: [{ kind: "must_find", file: "src/config.ts", start_line: 12, end_line: 12, severity: "CRITICAL", category: "security" }],
    source: null,
    source_finding_id: null,
    created_at: "2026-12-10T10:00:00Z",
    updated_at: "2026-12-10T10:00:00Z",
    last_result: { run_id: "r2", status: "passed", expected: 1, got: 1, ran_at: "2026-12-12T10:00:00Z" },
  } as unknown as EvalCaseListItem,
];

vi.mock("@/lib/hooks/evals", () => ({
  useEvalRuns: () => ({ data: [run("r2", 2, 0.75), run("r1", 1, 0.5)] }),
  useEvalCases: () => ({ data: cases, isLoading: false, refetch: vi.fn() }),
  useStartEvalRun: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteEvalCase: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/lib/contexts/toast", () => ({ notify: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/components/eval", async (orig) => ({
  ...(await orig<typeof import("@/components/eval")>()),
  EvalCaseModal: () => null,
  CompareRunsModal: ({ runIds }: { runIds: string[] }) => <div data-testid="compare">{runIds.join(",")}</div>,
}));

import { EvalsTab } from "./EvalsTab";

afterEach(cleanup);

describe("EvalsTab", () => {
  const agent = { id: "a1", name: "Security Reviewer" } as Agent;

  it("lists cases with their last result", () => {
    render(<EvalsTab agent={agent} />);
    expect(screen.getByText("stripe-key-leak")).toBeInTheDocument();
    expect(screen.getAllByTestId("eval-case-row")).toHaveLength(1);
  });

  it("shows run history and compares exactly two selected runs", () => {
    render(<EvalsTab agent={agent} />);
    expect(screen.getByText("detail.recentRuns")).toBeInTheDocument();
    const compare = screen.getByRole("button", { name: /detail.compare/ });
    expect(compare).toBeDisabled();
    const boxes = screen.getAllByRole("checkbox");
    fireEvent.click(boxes[0]!);
    expect(compare).toBeDisabled();
    fireEvent.click(boxes[1]!);
    expect(compare).not.toBeDisabled();
    fireEvent.click(compare);
    expect(screen.getByTestId("compare").textContent).toBe("r2,r1");
  });
});
