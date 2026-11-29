/**
 * PRRow — COST column: the row shows the USD cost of the PR's latest completed
 * review run in its own cell, and a dash (never $0.00) when there is none.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { PrMeta } from "@devdigest/shared";
import messages from "../../../../../../../messages/en/prReview.json";
import { PRRow } from "./PRRow";
import { formatUsd } from "@/lib/format-usd";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

// The FINDINGS cell loads the PR's reviews only on hover.
const usePrReviews = vi.fn((prId: string | null | undefined) => ({
  data: prId
    ? [
        {
          findings: [
            { id: "f1", severity: "WARNING", title: "No timeout", category: "bug", file: "a.ts", start_line: 3, confidence: 0.8, rationale: "r", dismissed_at: null },
            { id: "f2", severity: "CRITICAL", title: "SSRF", category: "security", file: "a.ts", start_line: 9, confidence: 0.95, rationale: "r", dismissed_at: null },
            { id: "f3", severity: "WARNING", title: "Dismissed one", category: "bug", file: "a.ts", start_line: 1, confidence: 0.9, rationale: "r", dismissed_at: "2026-11-28T10:00:00Z" },
          ],
        },
      ]
    : undefined,
}));
vi.mock("@/lib/hooks/reviews", () => ({ usePrReviews: (id: string | null | undefined) => usePrReviews(id) }));

afterEach(cleanup);

function pr(o: Partial<PrMeta>): PrMeta {
  return {
    id: "pr-1",
    number: 42,
    title: "Add run cost badge",
    author: "octocat",
    branch: "feat/cost",
    base: "main",
    head_sha: "abc123",
    additions: 10,
    deletions: 2,
    files_count: 2,
    status: "reviewed",
    opened_at: null,
    updated_at: null,
    score: 88,
    ...o,
  };
}

function renderRow(p: PrMeta) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
      <PRRow pr={p} repoId="repo-1" />
    </NextIntlClientProvider>,
  );
}

describe("PRRow COST column", () => {
  it("shows the total cost of all runs in its own column", () => {
    renderRow(pr({ total_cost_usd: 0.00421 }));
    const badge = screen.getByTestId("run-cost-badge");
    expect(badge.textContent).toBe("$0.0042");
    expect(badge.getAttribute("aria-label")).toBe("Total review cost $0.0042");
    // its own grid cell, not inline next to the PR number
    expect(screen.getByText("#42").contains(badge)).toBe(false);
    expect(screen.getByText("#42").parentElement!.contains(badge)).toBe(false);
  });

  it("puts COST between Status and Updated, as in the design", () => {
    const { container } = renderRow(pr({ total_cost_usd: 0.014 }));
    const cells = Array.from(container.firstElementChild!.children);
    const costIdx = cells.findIndex((c) => c.querySelector("[data-testid=run-cost-badge]"));
    const statusIdx = cells.findIndex((c) => c.textContent === "Reviewed");
    expect(costIdx).toBe(statusIdx + 1);
    expect(costIdx).toBe(cells.length - 2);
  });

  it("shows a dash, not $0.00, when the PR has no completed runs", () => {
    renderRow(pr({ score: null, total_cost_usd: null }));
    expect(screen.getByTestId("run-cost-badge").textContent).toBe("–");
    expect(screen.queryByText("$0.00")).toBeNull();
  });

  it("shows a dash when the field is absent (older API)", () => {
    renderRow(pr({}));
    expect(screen.getByTestId("run-cost-badge").textContent).toBe("–");
  });
});

describe("PRRow FINDINGS column", () => {
  it("shows severity counts from the list endpoint between Score and Status", () => {
    const { container } = renderRow(pr({ findings: { CRITICAL: 1, WARNING: 4 } }));
    expect(screen.getByTestId("timeline-severity-CRITICAL")).toHaveTextContent("1");
    expect(screen.getByTestId("timeline-severity-WARNING")).toHaveTextContent("4");
    expect(screen.queryByTestId("timeline-severity-SUGGESTION")).toBeNull();
    const cells = Array.from(container.firstElementChild!.children);
    const findingsIdx = cells.findIndex((c) => c.querySelector("[data-testid=timeline-severity-CRITICAL]"));
    const statusIdx = cells.findIndex((c) => c.textContent === "Reviewed");
    expect(findingsIdx).toBe(statusIdx - 1);
  });

  it("shows a dash and loads nothing when the PR has no findings", () => {
    renderRow(pr({ findings: null }));
    expect(screen.queryByTestId("timeline-severity-CRITICAL")).toBeNull();
    expect(usePrReviews).not.toHaveBeenCalledWith("pr-1");
  });

  it("loads the findings only on hover and lists the non-dismissed ones, most severe first", () => {
    usePrReviews.mockClear();
    renderRow(pr({ findings: { CRITICAL: 1, WARNING: 1 } }));
    expect(usePrReviews).not.toHaveBeenCalledWith("pr-1");
    fireEvent.mouseEnter(screen.getByTestId("timeline-severity-CRITICAL").parentElement!);
    expect(usePrReviews).toHaveBeenCalledWith("pr-1");
    const items = screen.getAllByTestId("timeline-finding");
    expect(items.map((i) => i.textContent)).toEqual([
      expect.stringContaining("SSRF"),
      expect.stringContaining("No timeout"),
    ]);
    expect(screen.getByRole("dialog", { name: "2 findings on this PR" })).toBeInTheDocument();
  });

  it("clicking a count pins the list without navigating; only a finding click opens the PR", () => {
    push.mockClear();
    renderRow(pr({ findings: { CRITICAL: 1, WARNING: 1 } }));
    fireEvent.click(screen.getByTestId("timeline-severity-CRITICAL"));
    expect(push).not.toHaveBeenCalled(); // neither the icon nor the row navigates
    expect(screen.getByRole("dialog", { name: "2 findings on this PR" })).toBeInTheDocument();
    // pinned: leaving the icons keeps the list open
    fireEvent.mouseLeave(screen.getByTestId("timeline-severity-CRITICAL").parentElement!);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getAllByTestId("timeline-finding")[1]!);
    expect(push).toHaveBeenCalledTimes(1);
    // deep link: the clicked finding (f1, the WARNING) opens on the PR page
    expect(push).toHaveBeenCalledWith("/repos/repo-1/pulls/42?tab=findings&finding=f1");
  });

  it("scrolling inside the list keeps it open; scrolling the page closes it", () => {
    renderRow(pr({ findings: { CRITICAL: 1, WARNING: 1 } }));
    fireEvent.mouseEnter(screen.getByTestId("timeline-severity-CRITICAL").parentElement!);
    const dialog = screen.getByRole("dialog");
    fireEvent.scroll(dialog);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.scroll(window);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a pinned list closes on Escape and on an outside click", () => {
    renderRow(pr({ findings: { CRITICAL: 1 } }));
    fireEvent.click(screen.getByTestId("timeline-severity-CRITICAL"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByTestId("timeline-severity-CRITICAL"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("formatUsd", () => {
  it("keeps precision for sub-cent costs", () => {
    expect(formatUsd(0)).toBe("$0");
    expect(formatUsd(0.00004)).toBe("<$0.0001");
    expect(formatUsd(0.0123)).toBe("$0.012");
    expect(formatUsd(2.5)).toBe("$2.50");
  });
});
