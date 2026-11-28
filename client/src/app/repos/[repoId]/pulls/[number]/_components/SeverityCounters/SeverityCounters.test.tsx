/**
 * SeverityCounters — one pill per severity with findings; clicking toggles the
 * filter. Zero-count levels are hidden, EXCEPT the active one, so the pill that
 * clears the filter never disappears (client/INSIGHTS.md).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Severity } from "@devdigest/shared";
import messages from "../../../../../../../../messages/en/prReview.json";
import { SeverityCounters } from "./SeverityCounters";

afterEach(cleanup);

function renderCounters(counts: Record<Severity, number>, active: Severity | null) {
  const onChange = vi.fn();
  const view = render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
      <SeverityCounters counts={counts} active={active} onChange={onChange} />
    </NextIntlClientProvider>,
  );
  return { onChange, ...view };
}

const counts = (o: Partial<Record<Severity, number>>) =>
  ({ CRITICAL: 0, WARNING: 0, SUGGESTION: 0, ...o }) as Record<Severity, number>;

describe("SeverityCounters", () => {
  it("shows non-zero levels and toggles the filter on click", () => {
    const { onChange } = renderCounters(counts({ CRITICAL: 1, WARNING: 3 }), null);

    const group = screen.getByRole("group", { name: "Filter findings by severity" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1 CRITICAL" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "3 WARNING" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /SUGGESTION/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "3 WARNING" }));
    expect(onChange).toHaveBeenCalledWith("WARNING");
  });

  it("keeps the active level visible at zero so the filter can be cleared", () => {
    const { onChange } = renderCounters(counts({ CRITICAL: 2 }), "WARNING");

    const active = screen.getByRole("button", { name: "0 WARNING" });
    expect(active).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("severity-counter-CRITICAL")).toHaveAttribute("data-state", "muted");

    fireEvent.click(active);
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("renders nothing when there are no findings and no active filter", () => {
    const { container } = renderCounters(counts({}), null);
    expect(container).toBeEmptyDOMElement();
  });
});
