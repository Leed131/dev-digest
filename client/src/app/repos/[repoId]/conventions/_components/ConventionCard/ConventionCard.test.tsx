import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ConventionCandidate } from "@devdigest/shared";
import messages from "../../../../../../../messages/en/conventions.json";
import { ConventionCard } from "./ConventionCard";

const C: ConventionCandidate = {
  id: "c1",
  rule: "Merge classes via the classNames helper",
  category: "ui components",
  evidence_path: "client/src/components/ui/Button.jsx",
  evidence_line: 33,
  evidence_snippet: "className={classNames(\n  variants[variant],\n  sizes[size],\n)}",
  confidence: 0.5,
  status: "pending",
  accepted: false,
  created_at: "2026-11-28T10:00:00Z",
};

function renderCard(over: Partial<ConventionCandidate> = {}) {
  const onStatus = vi.fn();
  const onEditRule = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={{ conventions: messages }}>
      <ConventionCard
        convention={{ ...C, ...over }}
        fileUrl={(p, a, b) => `https://github.com/o/r/blob/main/${p}#L${a}-L${b}`}
        onStatus={onStatus}
        onEditRule={onEditRule}
      />
    </NextIntlClientProvider>,
  );
  return { onStatus, onEditRule };
}

afterEach(cleanup);

describe("ConventionCard", () => {
  it("shows rule, category, evidence link to GitHub with the line range, and confidence", () => {
    renderCard();
    expect(screen.getByText(C.rule)).toBeInTheDocument();
    expect(screen.getByText("ui components")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "https://github.com/o/r/blob/main/client/src/components/ui/Button.jsx#L33-L36");
    expect(link).toHaveTextContent("client/src/components/ui/Button.jsx:33-36");
    expect(screen.getByText("50% confidence")).toBeInTheDocument();
  });

  it("accepts and rejects; clicking the active state again returns to pending", () => {
    const { onStatus } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(onStatus.mock.calls).toEqual([["accepted"], ["rejected"]]);
    cleanup();
    const second = renderCard({ status: "accepted", accepted: true });
    expect(screen.getByText("Accepted")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect(second.onStatus).toHaveBeenCalledWith("pending");
  });

  it("shows the Rejected badge", () => {
    renderCard({ status: "rejected" });
    expect(screen.getByText("Rejected")).toBeInTheDocument();
  });

  it("edits the rule text inline", () => {
    const { onEditRule } = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Edit rule" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "  New rule text " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onEditRule).toHaveBeenCalledWith("New rule text");
  });
});
