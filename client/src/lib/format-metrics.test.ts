import { expect, it } from "vitest";
import { acceptRateColor, formatDuration, formatPercent, formatUsd, formatUsdDelta } from "./format-metrics";

it("prints missing values as a dash and real zeros as zeros", () => {
  expect([formatUsd(null), formatDuration(null), formatPercent(null)]).toEqual(["—", "—", "—"]);
  expect([formatUsd(0), formatDuration(0), formatPercent(0)]).toEqual(["$0.00", "0s", "0%"]);
});

it("keeps sub-cent costs visible", () => {
  expect(formatUsd(0.0003)).toBe("$0.0003");
  expect(formatUsd(8.744)).toBe("$8.74");
  expect(formatUsd(0.0003, 2)).toBe("<$0.01");
  expect(formatUsdDelta(-1.2)).toBe("-$1.20");
});

it.each([
  [6200, "6.2s"],
  [5000, "5s"],
  [59_990, "1m 00s"],
  [735_000, "12m 15s"],
])("formats %i ms as %s", (ms, text) => {
  expect(formatDuration(ms)).toBe(text);
});

it("does not colour a small sample as good or bad", () => {
  expect(acceptRateColor(1, 1, 5)).toBe("var(--text-secondary)");
  expect(acceptRateColor(1, 5, 5)).toBe("var(--ok)");
});
