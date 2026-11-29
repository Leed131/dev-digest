import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { FindingRecord } from "@devdigest/shared";
import messages from "../../../../../../../../messages/en/prReview.json";

const mutate = vi.fn();
vi.mock("../../../../../../../lib/hooks/reviews", () => ({
  useFindingAction: () => ({ mutate, isPending: false }),
}));

import { FindingsPanel } from "./FindingsPanel";

afterEach(cleanup);

const FINDINGS: FindingRecord[] = [
  {
    id: "f1",
    severity: "CRITICAL",
    category: "security",
    title: "Hardcoded secret",
    file: "src/config.ts",
    start_line: 11,
    end_line: 11,
    rationale: "A secret is committed.",
    suggestion: null,
    confidence: 0.95,
    kind: "finding",
    trifecta_components: null,
    evidence: null,
    review_id: "r1",
    accepted_at: null,
    dismissed_at: null,
  },
];

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("FindingsPanel (smoke)", () => {
  it("renders the toolbar + a finding card", () => {
    renderWithIntl(<FindingsPanel findings={FINDINGS} prId="pr1" />);
    expect(screen.getByText("Hide low confidence")).toBeInTheDocument();
    expect(screen.getByText("Hardcoded secret")).toBeInTheDocument();
  });

  it("shows the empty state when nothing matches", () => {
    renderWithIntl(<FindingsPanel findings={[]} prId="pr1" />);
    expect(screen.getByText("No findings match")).toBeInTheDocument();
  });
});

function finding(id: string, severity: FindingRecord["severity"], confidence = 0.9, extra: Partial<FindingRecord> = {}): FindingRecord {
  return { ...FINDINGS[0]!, id, severity, confidence, title: `${severity} ${id}`, ...extra };
}

/** 1 CRITICAL · 3 WARNING (one low-confidence) · 1 SUGGESTION, like the design screenshot. */
const RUN: FindingRecord[] = [
  finding("c1", "CRITICAL"),
  finding("w1", "WARNING"),
  finding("w2", "WARNING"),
  finding("w3", "WARNING", 0.4),
  finding("s1", "SUGGESTION"),
];

const counter = (level: string) => screen.getByTestId(`severity-counter-${level}`);
const cardTitles = () => screen.queryAllByText(/^(CRITICAL|WARNING|SUGGESTION) \w+$/).map((n) => n.textContent);

describe("FindingsPanel severity counters", () => {
  afterEach(() => {
    mutate.mockClear();
    vi.restoreAllMocks();
  });

  it("shows one counter per level with counts matching the list", () => {
    renderWithIntl(<FindingsPanel findings={RUN} prId="pr1" />);
    expect(counter("CRITICAL")).toHaveTextContent("1 CRITICAL");
    expect(counter("WARNING")).toHaveTextContent("3 WARNING");
    expect(counter("SUGGESTION")).toHaveTextContent("1 SUGGESTION");
    expect(cardTitles()).toHaveLength(5);
  });

  it("filters the list to the clicked level, moves the highlight, and clears on a second click", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    renderWithIntl(<FindingsPanel findings={RUN} prId="pr1" />);

    fireEvent.click(counter("CRITICAL"));
    expect(cardTitles()).toEqual(["CRITICAL c1"]);
    expect(counter("CRITICAL")).toHaveAttribute("aria-pressed", "true");
    expect(counter("WARNING")).toHaveAttribute("data-state", "muted");

    fireEvent.click(counter("WARNING"));
    expect(cardTitles()).toEqual(["WARNING w1", "WARNING w2", "WARNING w3"]);
    expect(counter("CRITICAL")).toHaveAttribute("aria-pressed", "false");
    expect(counter("WARNING")).toHaveAttribute("data-state", "active");

    fireEvent.click(counter("WARNING"));
    expect(cardTitles()).toHaveLength(5);
    for (const l of ["CRITICAL", "WARNING", "SUGGESTION"]) {
      expect(counter(l)).toHaveAttribute("data-state", "idle");
    }

    // Counting and filtering are client-only: no request, no finding action.
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("combines with Hide low confidence", () => {
    renderWithIntl(<FindingsPanel findings={RUN} prId="pr1" />);
    fireEvent.click(counter("WARNING"));
    fireEvent.click(screen.getByRole("switch"));
    expect(cardTitles()).toEqual(["WARNING w1", "WARNING w2"]);
    expect(counter("WARNING")).toHaveTextContent("2 WARNING");
  });

  it("hides levels with zero findings", () => {
    renderWithIntl(<FindingsPanel findings={RUN.filter((f) => f.severity !== "CRITICAL")} prId="pr1" />);
    expect(screen.queryByTestId("severity-counter-CRITICAL")).toBeNull();
    expect(counter("WARNING")).toHaveTextContent("3 WARNING");
  });

  it("keeps the active level visible and shows the empty state when the filter leaves nothing", () => {
    const run = [finding("c1", "CRITICAL", 0.3), finding("w1", "WARNING")];
    renderWithIntl(<FindingsPanel findings={run} prId="pr1" />);
    fireEvent.click(counter("CRITICAL"));
    fireEvent.click(screen.getByRole("switch"));
    expect(counter("CRITICAL")).toHaveTextContent("0 CRITICAL");
    expect(screen.getByText("No findings match")).toBeInTheDocument();
    fireEvent.click(counter("CRITICAL"));
    expect(cardTitles()).toEqual(["WARNING w1"]);
  });

  it("recounts from new props after accept/dismiss refetches the run", () => {
    const { rerender } = renderWithIntl(<FindingsPanel findings={RUN} prId="pr1" />);
    fireEvent.click(counter("WARNING"));
    const next = RUN.map((f) => (f.id === "w1" ? { ...f, dismissed_at: "2026-11-28T10:00:00Z" } : f));
    rerender(
      <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
        <FindingsPanel findings={next} prId="pr1" />
      </NextIntlClientProvider>,
    );
    expect(counter("WARNING")).toHaveTextContent("3 WARNING");
    expect(within(screen.getByRole("group")).getAllByRole("button")).toHaveLength(3);
    expect(cardTitles()).toHaveLength(3);
  });
});

describe("FindingsPanel deep link (?finding=<id>)", () => {
  it("focuses, expands and scrolls to the target finding, clearing filters that hide it", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const list = [
      finding("a", "CRITICAL", 0.95, { rationale: "Rationale A" }),
      finding("b", "SUGGESTION", 0.3, { rationale: "Rationale B" }),
    ];
    const { rerender } = renderWithIntl(<FindingsPanel findings={list} prId="pr1" />);
    // hide the target first: low-confidence filter on
    fireEvent.click(screen.getByRole("switch"));
    expect(screen.queryByText("SUGGESTION b")).toBeNull();

    rerender(
      <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
        <FindingsPanel findings={list} prId="pr1" focusFindingId="b" focusNonce={1} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText("SUGGESTION b")).toBeInTheDocument(); // filter cleared
    expect(screen.getByText("Rationale B")).toBeInTheDocument(); // card expanded
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(scroll).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
  });
});
