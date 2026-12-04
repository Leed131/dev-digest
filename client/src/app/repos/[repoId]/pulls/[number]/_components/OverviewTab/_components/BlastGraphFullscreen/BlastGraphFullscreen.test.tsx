/**
 * BlastGraphFullscreen — modal with counted column headers, legend, path
 * highlight on hover, pin on click, and close via the × button / Esc.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { BlastRadius } from "@devdigest/shared";
import blastMessages from "../../../../../../../../../../messages/en/blast.json";
import { BlastGraphFullscreen } from "./BlastGraphFullscreen";

afterEach(cleanup);

const blast: BlastRadius = {
  changed_symbols: [
    { name: "formatPrice", file: "lib/pricing.ts", kind: "function" },
    { name: "calculateDiscount", file: "lib/pricing.ts", kind: "function" },
  ],
  downstream: [
    {
      symbol: "formatPrice",
      callers: [{ name: "getInvoice", file: "routes/invoices.routes.ts", line: 10, endpoints: ["GET /invoices/:id"], crons: ["@daily"] }],
      endpoints_affected: ["GET /invoices/:id"],
      crons_affected: ["@daily"],
    },
    {
      symbol: "calculateDiscount",
      callers: [{ name: "checkout", file: "routes/cart.routes.ts", line: 17, endpoints: ["POST /cart/checkout"] }],
      endpoints_affected: ["POST /cart/checkout"],
      crons_affected: [],
    },
  ],
  summary: "2 changed symbol(s), 2 caller(s) in 2 file(s), 2 endpoint(s), 1 cron(s)",
};

function renderModal(onClose = vi.fn()) {
  render(
    <NextIntlClientProvider locale="en" messages={{ blast: blastMessages }}>
      <BlastGraphFullscreen blast={blast} onClose={onClose} />
    </NextIntlClientProvider>,
  );
  return onClose;
}

const node = (label: string) => screen.getByRole("button", { name: new RegExp(`^${label}`) });

describe("BlastGraphFullscreen", () => {
  it("shows counted column headers, the summary and the legend", () => {
    renderModal();
    for (const h of ["2 SYMBOLS", "2 CALLERS", "2 ENDPOINTS", "1 CRON"]) expect(screen.getByText(h)).toBeInTheDocument();
    expect(screen.getByText(blast.summary)).toBeInTheDocument();
    const legend = screen.getByTestId("blast-fs-legend");
    for (const l of ["Changed symbol", "Caller", "Endpoint", "Cron / job"]) expect(legend).toHaveTextContent(l);
    expect(screen.getByText("invoices.routes.ts:10")).toBeInTheDocument();
  });

  it("highlights the hovered symbol's path and dims the rest", () => {
    renderModal();
    const sym = node("formatPrice \\(function\\)");
    fireEvent.mouseEnter(sym);
    expect(node("getInvoice")).toHaveAttribute("data-dimmed", "false");
    expect(node("GET /invoices/:id")).toHaveAttribute("data-dimmed", "false");
    expect(node("@daily")).toHaveAttribute("data-dimmed", "false");
    expect(node("checkout")).toHaveAttribute("data-dimmed", "true");
    expect(node("calculateDiscount")).toHaveAttribute("data-dimmed", "true");
    fireEvent.mouseLeave(sym);
    expect(node("checkout")).toHaveAttribute("data-dimmed", "false");
  });

  it("pins the highlight on click and unpins on a second click", () => {
    renderModal();
    const ep = node("POST /cart/checkout");
    fireEvent.click(ep);
    expect(ep).toHaveAttribute("aria-pressed", "true");
    expect(node("formatPrice")).toHaveAttribute("data-dimmed", "true");
    expect(node("calculateDiscount")).toHaveAttribute("data-dimmed", "false");
    fireEvent.click(ep);
    expect(ep).toHaveAttribute("aria-pressed", "false");
  });

  it("closes with the × button and with Esc", () => {
    const onClose = renderModal();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
