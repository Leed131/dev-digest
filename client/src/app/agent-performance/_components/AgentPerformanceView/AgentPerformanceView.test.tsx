import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/en/agentPerformance.json";
import { perf, perfRow } from "./fixtures";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/agent-performance",
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { AgentPerformanceView } from "./AgentPerformanceView";

const fetchMock = vi.fn();

beforeEach(() => {
  nav.search = "";
  nav.replace.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const respond = (body: unknown, status = 200) => fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status }));

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={{ agentPerformance: messages }}>
        <AgentPerformanceView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const withData = perf({
  summary: {
    runs: 11,
    total_cost_usd: 0.45,
    runs_without_cost: 1,
    prev_total_cost_usd: 0.6,
    avg_accept_rate: 7 / 11,
    decisions: 11,
    most_active_agent: { agent_id: "Good", agent_name: "Good", runs: 10, accept_rate: 0.6, decisions: 10 },
  },
  runs_series: [
    { label: "a", value: 4 },
    { label: "b", value: 7 },
  ],
  agents: [
    perfRow("Lucky", { runs: 1, accepted: 1, dismissed: 0, decisions: 1, accept_rate: 1 }),
    perfRow("Good"),
    perfRow("Idle", { runs: 0, decisions: 0, accept_rate: null, total_cost_usd: null, avg_cost_usd: null, avg_latency_ms: null, last_run_at: null }),
  ],
  cost_by_agent: [
    { key: "Good", label: "Good", value: 0.4, runs: 10 },
    { key: "Lucky", label: "Lucky", value: 0.05, runs: 1 },
  ],
  cost_by_model: [{ key: "gpt-4.1", label: "gpt-4.1", value: 0.45, runs: 11 }],
});

describe("AgentPerformanceView", () => {
  it("shows totals with their denominators and marks the cost as an estimate", async () => {
    respond(withData);
    renderView();
    const cost = await screen.findByRole("region", { name: "Total cost (30D)" });
    expect(within(cost).getByText("$0.4500")).toBeInTheDocument();
    expect(within(cost).getByText("-$0.1500")).toBeInTheDocument();
    expect(within(cost).getByText("DevDigest estimate")).toBeInTheDocument();
    expect(within(cost).getByText(/1 run has no recorded cost/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Avg accept rate" })).getByText("of 11 decisions")).toBeInTheDocument();
    expect(screen.getByText(/Provider billing: not connected/)).toBeInTheDocument();
  });

  it("ranks a small sample after real ones and gives idle agents no numbers", async () => {
    respond(withData);
    renderView();
    const rows = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getByRole("link").getAttribute("aria-label"))).toEqual([
      "View stats of Good",
      "View stats of Lucky",
      "View stats of Idle",
    ]);
    expect(within(rows[1]!).getByText("small sample")).toBeInTheDocument();
    expect(within(rows[2]!).getByText("No runs in this period")).toBeInTheDocument();
    expect(rows[2]).not.toHaveTextContent(/0%|\$0/);
  });

  it("sends one GET; sorting and expanding send nothing", async () => {
    respond(withData);
    renderView();
    fireEvent.click(await screen.findByRole("button", { name: /^Runs/ }));
    fireEvent.click(screen.getByRole("button", { name: "Show details of Good" }));
    expect(screen.getByText("6 accepted · 4 dismissed · 2 pending")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toMatch(/\/agents\/performance\?days=30$/);
    expect(fetchMock.mock.calls[0]![1]?.method).toBeUndefined();
  });

  it("View opens the Stats tab for the same period", async () => {
    nav.search = "period=custom&from=2026-01-01&to=2026-01-07";
    respond(withData);
    renderView();
    expect(await screen.findByRole("link", { name: "View stats of Good" })).toHaveAttribute(
      "href",
      "/agents/Good?tab=stats&period=custom&from=2026-01-01&to=2026-01-07",
    );
  });

  it("marks small samples in the summary cards and drops the coloured ring", async () => {
    const active = { ...withData.summary.most_active_agent!, accept_rate: 1, decisions: 1 };
    respond({ ...withData, summary: { ...withData.summary, avg_accept_rate: 1, decisions: 1, most_active_agent: active } });
    renderView();
    const rate = await screen.findByRole("region", { name: "Avg accept rate" });
    expect(within(rate).getByText("small sample")).toBeInTheDocument();
    expect(within(rate).queryByText("100")).not.toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Most-active agent" })).getByText("small sample")).toBeInTheDocument();
  });

  it("changes the period through the URL", async () => {
    respond(withData);
    renderView();
    fireEvent.click(screen.getByRole("button", { name: "Period: 30 days" }));
    fireEvent.click(screen.getByRole("button", { name: "1 day" }));
    expect(nav.replace).toHaveBeenCalledWith("/agent-performance?period=1d", { scroll: false });
  });

  it.each([
    [false, "No agent runs yet"],
    [true, "No runs in this period"],
  ])("empty state (runs outside the period: %s)", async (outside, title) => {
    respond(perf({ has_runs_outside_period: outside, agents: [perfRow("Idle", { runs: 0 })] }));
    const { container } = renderView();
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/\$0|0%/);
  });

  it("shows neither zeros nor old numbers while loading", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    const { container } = renderView();
    expect(screen.getByRole("status", { name: "Loading agent performance" })).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/\$|%|Total runs/);
  });

  it("shows an error with Retry and no numbers", async () => {
    respond({ error: { code: "internal", message: "boom" } }, 500);
    const { container } = renderView();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load agent performance");
    expect(container).not.toHaveTextContent(/\$|%|Total runs/);

    respond(withData);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });
});
