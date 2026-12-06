import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../../../messages/en/onboarding.json";
import { TourSections } from "./TourSections";
import { makeSkeleton, makeTour } from "../../fixtures";

const wrap = (ui: React.ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ onboarding: messages }}>
      {ui}
    </NextIntlClientProvider>,
  );

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("TourSections", () => {
  it("AC-3: renders the five sections in order with stable anchors", () => {
    wrap(<TourSections tour={makeTour()} />);
    const ids = Array.from(document.querySelectorAll("section")).map((e) => e.id);
    expect(ids).toEqual(["architecture-overview", "critical-paths", "how-to-run-locally", "guided-reading-path", "first-tasks"]);
  });

  it("AC-3, AC-33: each section toggle exposes aria-expanded and collapses its body", () => {
    wrap(<TourSections tour={makeTour()} />);
    const toggle = screen.getByRole("button", { name: /Critical paths/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById("critical-paths-body")?.hasAttribute("hidden")).toBe(true);
  });

  it("AC-12: architecture shows prose with inline code and a CSS box diagram", () => {
    wrap(<TourSections tour={makeTour()} />);
    const arch = document.getElementById("architecture-overview")!;
    expect(within(arch).getAllByText("src/server.ts")[0]!.tagName).toBe("CODE");
    expect(within(arch).getByLabelText("Architecture diagram")).toBeTruthy();
    expect(within(arch).getByText("client → server.ts")).toBeTruthy();
  });

  it("AC-12: architecture prose renders Markdown, including a bullet list written on one line", () => {
    const tour = makeTour();
    tour.sections.architecture.prose = "Ky is a tiny HTTP client. - **Stack**: TypeScript - **Entry point**: `source/index.ts`";
    wrap(<TourSections tour={tour} />);
    const arch = document.getElementById("architecture-overview")!;
    expect(within(arch).queryByText(/\*\*/)).toBeNull();
    expect(within(arch).getByText("Stack").tagName).toBe("STRONG");
    expect(within(arch).getAllByRole("listitem").length).toBeGreaterThanOrEqual(2);
    expect(within(arch).getByText("source/index.ts").tagName).toBe("CODE");
  });

  it("AC-11, AC-28: critical paths list a reason and an Open link to the blob at the head sha", () => {
    wrap(<TourSections tour={makeTour()} />);
    const section = document.getElementById("critical-paths")!;
    expect(within(section).getByText(/App bootstrap/)).toBeTruthy();
    const open = within(section).getByRole("link", { name: "Open src/server.ts on GitHub" });
    expect(open.getAttribute("href")).toBe("https://github.com/acme/payments-api/blob/abc123/src/server.ts");
    expect(open.getAttribute("target")).toBe("_blank");
  });

  it("AC-13: run-locally commands are numbered and the copy button writes the command to the clipboard", () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    wrap(<TourSections tour={makeTour()} />);
    const section = document.getElementById("how-to-run-locally")!;
    expect(section.querySelectorAll("ol > li")).toHaveLength(2);
    fireEvent.click(within(section).getByRole("button", { name: "Copy command 2" }));
    expect(writeText).toHaveBeenCalledWith("pnpm dev");
  });

  it("AC-14: First tasks is shown for a ready tour and hidden for a skeleton", () => {
    wrap(<TourSections tour={makeTour()} />);
    expect(screen.getByRole("button", { name: /First tasks/ })).toBeTruthy();
    expect(screen.getByText("Add a health check")).toBeTruthy();
    cleanup();
    wrap(<TourSections tour={makeSkeleton()} />);
    expect(screen.queryByRole("button", { name: /First tasks/ })).toBeNull();
    expect(document.getElementById("first-tasks")).toBeNull();
  });

  it("AC-18: every section shows how many verified files it is grounded in", () => {
    wrap(<TourSections tour={makeTour()} />);
    expect(within(document.getElementById("critical-paths")!).getByText("grounded in 2 files")).toBeTruthy();
    expect(within(document.getElementById("how-to-run-locally")!).getByText("grounded in 1 file")).toBeTruthy();
  });
});
