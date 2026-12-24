import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import type { AgentStats } from "@devdigest/shared";
import performanceMessages from "../../../../../../../../messages/en/agentPerformance.json";
import runsMessages from "../../../../../../../../messages/en/runs.json";

vi.mock("next/navigation", () => ({
  usePathname: () => "/agents/ag1",
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("tab=stats&period=1d"),
}));

import { StatsTab } from "./StatsTab";

const STATS: AgentStats = {
  agent_id: "ag1",
  agent_name: "Security Reviewer",
  period: { from: "2026-12-23T12:00:00.000Z", to: "2026-12-24T12:00:00.000Z" },
  min_decisions: 5,
  cost_source: "devdigest_estimate",
  trend: [],
  runs: 3,
  unsuccessful_runs: 1,
  findings_total: 4,
  accepted: 2,
  dismissed: 1,
  pending: 1,
  findings_without_details: 5,
  decisions: 3,
  accept_rate: 2 / 3,
  dismiss_rate: 1 / 3,
  avg_findings_per_run: 2,
  total_cost_usd: 0.06,
  runs_without_cost: 1,
  avg_cost_usd: 0.03,
  avg_latency_ms: 5000,
  last_run_at: "2026-12-24T10:00:00.000Z",
  findings_by_severity: { CRITICAL: 1, WARNING: 2, SUGGESTION: 1 },
  cost_by_model: [{ key: "gpt-4.1", label: "gpt-4.1", value: 0.06, runs: 2 }],
};

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderTab(body: unknown, status = 200) {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NextIntlClientProvider
        locale="en"
        timeZone="UTC"
        messages={{ runs: runsMessages, agentPerformance: performanceMessages }}
      >
        <StatsTab agentId="ag1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

it("reads the period from the URL and shows the denominator", async () => {
  renderTab(STATS);
  expect(await screen.findByText("2 of 3")).toBeInTheDocument();
  expect(screen.getByText("small sample")).toBeInTheDocument();
  expect(screen.getByText(/5 more findings were reported by CI runs/)).toBeInTheDocument();
  expect(screen.getByText("5s")).toBeInTheDocument();
  expect(screen.getByText(/1 run has no recorded cost/)).toBeInTheDocument();
  expect(fetchMock.mock.calls[0]![0]).toMatch(/\/agents\/ag1\/stats\?days=1$/);
});

it("shows an empty state instead of zeros", async () => {
  const { container } = renderTab({ ...STATS, runs: 0 });
  expect(await screen.findByText("No runs in this period")).toBeInTheDocument();
  expect(container).not.toHaveTextContent(/\$0|0%/);
});

it("shows an error state", async () => {
  renderTab({ error: { code: "internal", message: "boom" } }, 500);
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load stats");
});
