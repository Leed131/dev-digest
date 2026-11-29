/**
 * FindingsSummary — per-severity icon counts (zero levels hidden) with a
 * popover list, most severe first. Hover/focus opens it (and fires onHover for
 * lazy loading); an icon click pins it without navigating; only a finding
 * click calls onOpen; Escape closes it.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { FindingRecord } from "@devdigest/shared";
import messages from "../../../messages/en/prReview.json";
import { FindingsSummary, hasSeverityCounts, severityCounts } from "./FindingsSummary";

afterEach(cleanup);

const finding = (o: Partial<FindingRecord>) =>
  ({
    id: "f",
    severity: "WARNING",
    title: "Untitled",
    category: "bug",
    file: "src/a.ts",
    start_line: 1,
    confidence: 0.8,
    rationale: "because",
    ...o,
  }) as FindingRecord;

const findings = [
  finding({ id: "w1", severity: "WARNING", title: "No request timeout", start_line: 3 }),
  finding({ id: "c1", severity: "CRITICAL", title: "SSRF via webhook URL", category: "security", start_line: 9, confidence: 0.95 }),
];

function renderSummary(props: Partial<React.ComponentProps<typeof FindingsSummary>> = {}) {
  const onHover = vi.fn();
  const onOpen = vi.fn();
  const rowClick = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
      <div onClick={rowClick}>
        <FindingsSummary
          counts={severityCounts(findings)}
          findings={findings}
          heading="2 findings on this PR"
          onHover={onHover}
          onOpen={onOpen}
          {...props}
        />
      </div>
    </NextIntlClientProvider>,
  );
  return { onHover, onOpen, rowClick };
}

describe("FindingsSummary", () => {
  it("shows counts per non-zero level and lists findings most severe first on hover", () => {
    const { onHover } = renderSummary();

    expect(screen.getByRole("button", { name: "1 CRITICAL" })).toHaveTextContent("1");
    expect(screen.getByRole("button", { name: "1 WARNING" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /SUGGESTION/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByRole("button", { name: "1 CRITICAL" }).parentElement!);
    expect(onHover).toHaveBeenCalledTimes(1);
    const dialog = screen.getByRole("dialog", { name: "2 findings on this PR" });
    const titles = within(dialog).getAllByTestId("timeline-finding").map((el) => el.textContent);
    expect(titles[0]).toContain("SSRF via webhook URL");
    expect(titles[1]).toContain("No request timeout");
    expect(within(dialog).getByText("src/a.ts:9 · 95% conf")).toBeInTheDocument();
  });

  it("pins on icon click without navigating; a finding click opens; Escape closes", () => {
    const { onOpen, rowClick } = renderSummary();

    fireEvent.click(screen.getByRole("button", { name: "1 WARNING" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(onOpen).not.toHaveBeenCalled();
    expect(rowClick).not.toHaveBeenCalled();

    fireEvent.click(within(screen.getByRole("dialog")).getAllByTestId("timeline-finding")[0]!);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen.mock.calls[0]![0]).toMatchObject({ id: "c1" }); // most severe first
    expect(rowClick).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "1 WARNING" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a loading line while findings are not loaded yet", () => {
    renderSummary({ findings: undefined });
    fireEvent.click(screen.getByRole("button", { name: "1 CRITICAL" }));
    expect(within(screen.getByRole("dialog")).getByText("Loading findings…")).toBeInTheDocument();
  });

  it("hasSeverityCounts is false for zero or missing counts", () => {
    expect(hasSeverityCounts({ CRITICAL: 0, WARNING: 0 })).toBe(false);
    expect(hasSeverityCounts({ SUGGESTION: 2 })).toBe(true);
    expect(hasSeverityCounts(null)).toBe(false);
  });
});
