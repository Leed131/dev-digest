import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../../../messages/en/onboarding.json";
import { StatusChip } from "./StatusChip";
import { makeSkeleton, makeTour } from "../../fixtures";

const wrap = (ui: React.ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ onboarding: messages }}>
      {ui}
    </NextIntlClientProvider>,
  );

afterEach(cleanup);

describe("StatusChip", () => {
  it("AC-22: ready shows AI-enhanced with model, tokens and cost", () => {
    wrap(<StatusChip tour={makeTour()} />);
    expect(screen.getByText("AI-enhanced")).toBeTruthy();
    expect(screen.getByText(/gpt-test · 1,500 tokens · \$0\.012/)).toBeTruthy();
  });

  it("AC-22: ready with unknown cost says so instead of rendering $0", () => {
    wrap(<StatusChip tour={makeTour({ cost_usd: null })} />);
    expect(screen.getByText(/cost unknown/)).toBeTruthy();
  });

  it("AC-22: skeleton_index_degraded is labelled deterministic with its reason, no model or cost", () => {
    wrap(<StatusChip tour={makeSkeleton()} />);
    expect(screen.getByText("Deterministic · index degraded")).toBeTruthy();
    expect(screen.getByText(/the repository index is degraded/)).toBeTruthy();
    expect(screen.queryByText(/tokens/)).toBeNull();
  });

  it("AC-22: skeleton_llm_failed is labelled in text, not by colour alone", () => {
    wrap(<StatusChip tour={makeSkeleton({ status: "skeleton_llm_failed", reason: "llm_failed" })} />);
    expect(screen.getByText("Deterministic · AI step failed")).toBeTruthy();
  });

  it("AC-22: an unknown reason code is shown raw rather than dropped", () => {
    wrap(<StatusChip tour={makeSkeleton({ reason: "weird_code" })} />);
    expect(screen.getByText(/weird_code/)).toBeTruthy();
  });

  it("AC-33: every status and reason key used by the chip exists in the message catalog", () => {
    const status = messages.tour.status as Record<string, unknown>;
    for (const k of ["ready", "skeleton_index_degraded", "skeleton_llm_failed"]) expect(typeof status[k]).toBe("string");
    for (const k of ["index_degraded", "index_partial", "index_failed", "index_none", "no_stack_or_scripts", "no_clone", "llm_failed"])
      expect(typeof (messages.tour.status.reasons as Record<string, unknown>)[k]).toBe("string");
  });
});
