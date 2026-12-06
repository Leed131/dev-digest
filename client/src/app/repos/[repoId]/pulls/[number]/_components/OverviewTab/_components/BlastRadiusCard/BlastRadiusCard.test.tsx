/**
 * BlastRadiusCard — inline stats row, Tree/Graph toggle, GitHub caller links,
 * endpoint/cron chips, tree expand/collapse, empty state, unattributed
 * endpoints, the degraded badge with Resync and the prior-PRs block. Hooks are
 * mocked (no network).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { BlastRadius, PrHistory } from "@devdigest/shared";
import blastMessages from "../../../../../../../../../../messages/en/blast.json";
import { githubBlobUrl } from "@/lib/github-urls";

const blastState: { data: BlastRadius | undefined; isLoading: boolean; isError: boolean } = {
  data: undefined,
  isLoading: false,
  isError: false,
};
const historyState: { data: PrHistory | undefined } = { data: undefined };
const refetch = vi.fn();
const resyncMutate = vi.fn();

vi.mock("../../../../../../../../../lib/hooks/blast", () => ({
  useBlastRadius: () => ({ ...blastState, refetch }),
  usePrHistory: () => ({ data: historyState.data }),
}));
vi.mock("../../../../../../../../../lib/hooks/repo-intel", () => ({
  useResyncRepoIntel: () => ({ mutate: resyncMutate, isPending: false }),
  useRepoIntelStatus: () => ({ data: undefined }),
}));

import { BlastRadiusCard } from "./BlastRadiusCard";

afterEach(() => {
  cleanup();
  blastState.data = undefined;
  blastState.isLoading = false;
  blastState.isError = false;
  historyState.data = undefined;
  refetch.mockReset();
  resyncMutate.mockReset();
});

const base: BlastRadius = {
  changed_symbols: [
    { name: "loadConfig", file: "src/config.ts", kind: "function" },
    { name: "parseEnv", file: "src/env.ts", kind: "function" },
    { name: "idle", file: "src/idle.ts", kind: "function" },
  ],
  downstream: [
    {
      symbol: "loadConfig",
      callers: [
        { name: "boot", file: "src/server.ts", line: 10, endpoints: ["GET /health"] },
        { name: "main", file: "src/main.ts", line: 4 },
      ],
      endpoints_affected: ["GET /health"],
      crons_affected: ["0 * * * *"],
    },
    {
      symbol: "parseEnv",
      callers: [{ name: "init", file: "src/init.ts", line: 2 }],
      endpoints_affected: [],
      crons_affected: [],
    },
  ],
  summary: "3 changed symbol(s), 3 caller(s) in 3 file(s), 1 endpoint(s), 1 cron(s)",
  degraded: false,
};

function renderCard(repoFullName: string | null = "acme/app") {
  return render(
    <NextIntlClientProvider locale="en" messages={{ blast: blastMessages }}>
      <BlastRadiusCard prId="pr-1" repoId="repo-1" repoFullName={repoFullName} headSha="abc123" />
    </NextIntlClientProvider>,
  );
}

describe("BlastRadiusCard", () => {
  it("shows the stats row computed from the data", () => {
    blastState.data = base;
    renderCard();
    expect(screen.getByTestId("blast-stat-symbols")).toHaveTextContent("3");
    expect(screen.getByTestId("blast-stat-callers")).toHaveTextContent("3");
    expect(screen.getByTestId("blast-stat-endpoints")).toHaveTextContent("1");
    expect(screen.getByTestId("blast-stat-crons")).toHaveTextContent("1");
    expect(screen.queryByTestId("blast-degraded-badge")).not.toBeInTheDocument();
    expect(screen.getByTestId("blast-no-callers")).toHaveTextContent("idle");
  });

  it("links callers to the GitHub blob at the PR head", () => {
    blastState.data = base;
    renderCard();
    const links = screen.getAllByTestId("blast-caller-link");
    expect(links).toHaveLength(2); // only the first symbol is open by default
    expect(links[0]).toHaveAttribute("href", githubBlobUrl("acme/app", "abc123", "src/server.ts", 10));
    expect(links[0]).toHaveTextContent("src/server.ts:10");
  });

  it("renders plain text when the repo name is unknown", () => {
    blastState.data = base;
    renderCard(null);
    const link = screen.getAllByTestId("blast-caller-link")[0]!;
    expect(link.tagName).toBe("SPAN");
    expect(link).not.toHaveAttribute("href");
  });

  it("shows endpoint and cron chips in separate groups", () => {
    blastState.data = base;
    renderCard();
    expect(screen.getByTestId("blast-endpoints")).toHaveTextContent("GET /health");
    expect(screen.getByTestId("blast-crons")).toHaveTextContent("0 * * * *");
    expect(screen.getByTestId("blast-endpoints")).not.toHaveTextContent("0 * * * *");
    // No section headings: the chips stand alone under the callers.
    expect(screen.queryByText("Endpoints")).not.toBeInTheDocument();
    expect(screen.queryByText("Cron jobs")).not.toBeInTheDocument();
  });

  it("renders symbol rows like the design: name() + caller count, declaration as tooltip", () => {
    blastState.data = base;
    renderCard();
    const row = screen.getAllByTestId("blast-symbol")[0]!;
    expect(row).toHaveTextContent("loadConfig()");
    expect(row).toHaveTextContent("2 callers");
    expect(row).not.toHaveTextContent("src/config.ts");
    expect(screen.getAllByRole("button", { expanded: true })[0]).toHaveAttribute("title", "src/config.ts (function)");
    // The enclosing function is the link tooltip, not tree text.
    expect(screen.getAllByTestId("blast-caller-link")[0]).toHaveAttribute("title", "boot");
    expect(row).not.toHaveTextContent("boot");
  });

  it("opens the full-screen graph and closes it with Esc", () => {
    blastState.data = base;
    renderCard();
    expect(screen.queryByTestId("blast-graph-fullscreen")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("blast-graph-expand"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("blast-graph-fullscreen")).toBeInTheDocument();
    expect(within(dialog).getByText("2 SYMBOLS")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("blast-graph-fullscreen")).not.toBeInTheDocument();
  });

  it("hides the full-screen button when nothing has callers", () => {
    blastState.data = { ...base, downstream: [] };
    renderCard();
    expect(screen.queryByTestId("blast-graph-expand")).not.toBeInTheDocument();
  });

  it("switches between the tree and the graph view", () => {
    blastState.data = base;
    renderCard();
    expect(screen.getByTestId("blast-view-toggle")).toBeInTheDocument();
    expect(screen.queryByTestId("blast-graph")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("blast-view-graph"));
    expect(screen.getByTestId("blast-graph")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Blast radius graph" })).toHaveTextContent("loadConfig()");
    expect(screen.getByRole("img", { name: "Blast radius graph" })).toHaveTextContent("boot");
    expect(screen.getByRole("img", { name: "Blast radius graph" })).toHaveTextContent("GET /health");
    expect(screen.queryByTestId("blast-symbol")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("blast-view-tree"));
    expect(screen.getAllByTestId("blast-symbol")).toHaveLength(2);
  });

  it("hides prior PRs while loading, then shows them collapsed and expands them", () => {
    renderCard();
    expect(screen.queryByTestId("blast-prior-prs")).not.toBeInTheDocument();
    cleanup();
    blastState.data = base;
    historyState.data = {
      history: [
        { pr_number: 401, title: "Introduce public API", merged_at: "2026-03-18T10:00:00Z", author: "deepak.r", files_overlap: ["src/a.ts", "src/b.ts", "src/c.ts", "src/d.ts"], notes: "" },
      ],
    };
    renderCard();
    const block = screen.getByTestId("blast-prior-prs");
    expect(block).toHaveTextContent("Prior PRs touching these files");
    expect(block).not.toHaveTextContent("Introduce public API");
    fireEvent.click(within(block).getByRole("button"));
    expect(block).toHaveTextContent("#401");
    expect(block).toHaveTextContent("Introduce public API");
    expect(block).toHaveTextContent("deepak.r · 2026-03-18");
    expect(block).toHaveTextContent("Touched: src/a.ts, src/b.ts, src/c.ts, +1 more");
    expect(within(block).getByRole("link", { name: "#401" })).toHaveAttribute("href", "https://github.com/acme/app/pull/401");
  });

  it("shows an empty prior-PRs line when no merged PR touched the files", () => {
    blastState.data = base;
    historyState.data = { history: [] };
    renderCard();
    const block = screen.getByTestId("blast-prior-prs");
    expect(block).toHaveTextContent("0");
    fireEvent.click(within(block).getByRole("button"));
    expect(block).toHaveTextContent("No earlier merged PRs touched these files.");
  });

  it("expands and collapses symbol rows", () => {
    blastState.data = base;
    renderCard();
    const rows = screen.getAllByRole("button", { expanded: false });
    expect(rows).toHaveLength(1); // parseEnv is collapsed
    fireEvent.click(rows[0]!);
    expect(screen.getAllByTestId("blast-caller-link")).toHaveLength(3);
    const first = screen.getAllByRole("button", { expanded: true })[0]!;
    fireEvent.click(first);
    expect(screen.getAllByTestId("blast-caller-link")).toHaveLength(1);
  });

  it("caps long caller and endpoint lists until Show more", () => {
    const callers = Array.from({ length: 9 }, (_, i) => ({ name: `c${i}`, file: `src/c${i}.ts`, line: i + 1 }));
    const endpoints = Array.from({ length: 6 }, (_, i) => `GET /e${i}`);
    blastState.data = {
      ...base,
      downstream: [{ ...base.downstream[0]!, callers, endpoints_affected: endpoints }],
    };
    renderCard();
    expect(screen.getAllByTestId("blast-caller-link")).toHaveLength(6);
    expect(screen.getByTestId("blast-endpoints")).not.toHaveTextContent("GET /e5");
    fireEvent.click(screen.getByRole("button", { name: "Show 5 more" }));
    expect(screen.getAllByTestId("blast-caller-link")).toHaveLength(9);
    expect(screen.getByTestId("blast-endpoints")).toHaveTextContent("GET /e5");
    expect(screen.getByRole("button", { name: "Show less" })).toBeInTheDocument();
  });

  it("shows the neutral empty state without a degraded badge", () => {
    blastState.data = { ...base, downstream: [], summary: "x" };
    renderCard();
    expect(screen.getByTestId("blast-no-downstream")).toHaveTextContent("3 changed symbol(s), no downstream callers found.");
    expect(screen.queryByTestId("blast-degraded-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("blast-resync")).not.toBeInTheDocument();
  });

  it("shows the degraded badge with a human reason and Resync", () => {
    blastState.data = { ...base, degraded: true, reason: "index_partial" };
    renderCard();
    expect(screen.getByTestId("blast-degraded-badge")).toHaveTextContent("Index incomplete");
    expect(screen.getByTestId("blast-degraded-reason")).toHaveTextContent("only partly indexed");
    fireEvent.click(screen.getByTestId("blast-resync"));
    expect(resyncMutate).toHaveBeenCalledTimes(1);
  });

  it("lists endpoints not attributed to any symbol and counts them once", () => {
    blastState.data = {
      ...base,
      degraded: true,
      reason: "no_data",
      downstream: base.downstream.map((d) => ({ ...d, endpoints_affected: [] })),
      impacted_endpoints: ["GET /a", "POST /b"],
    };
    renderCard();
    expect(screen.getByTestId("blast-unattributed-endpoints")).toHaveTextContent("Impacted endpoints (not attributed to a symbol)");
    expect(screen.getByTestId("blast-unattributed-endpoints")).toHaveTextContent("GET /a");
    expect(screen.getByTestId("blast-unattributed-endpoints")).toHaveTextContent("POST /b");
    expect(screen.getByTestId("blast-stat-endpoints")).toHaveTextContent("2");
  });

  it("shows loading and error states", () => {
    blastState.isLoading = true;
    renderCard();
    expect(screen.getByText("Loading blast radius…")).toBeInTheDocument();
    cleanup();
    blastState.isLoading = false;
    blastState.isError = true;
    renderCard();
    expect(screen.getByText("Could not load the blast radius.")).toBeInTheDocument();
  });
});
