/* format-metrics.ts — one way to print run metrics, so the same number looks
   the same on Agent Performance and on the agent Stats tab. */

export const NO_VALUE = "—";

/** Runs often cost fractions of a cent: keep four decimals below $1. */
export function usdDigits(value: number | null): number {
  return value !== null && value !== 0 && Math.abs(value) < 1 ? 4 : 2;
}

/** Pass the digits of the total when printing its parts, so the column lines up and adds up. */
export function formatUsd(value: number | null, digits = usdDigits(value)): string {
  if (value === null) return NO_VALUE;
  const smallest = 10 ** -digits;
  if (value > 0 && value < smallest / 2) return `<$${smallest.toFixed(digits)}`;
  return `$${value.toFixed(digits)}`;
}

export function formatUsdDelta(delta: number, digits = usdDigits(delta)): string {
  return `${delta < 0 ? "-" : "+"}${formatUsd(Math.abs(delta), digits)}`;
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return NO_VALUE;
  const seconds = ms / 1000;
  if (seconds < 59.95) return `${Number(seconds.toFixed(1))}s`;
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, "0")}s`;
}

export function toPercent(rate: number): number {
  return Math.round(rate * 100);
}

export function formatPercent(rate: number | null): string {
  return rate === null ? NO_VALUE : `${toPercent(rate)}%`;
}

const GOOD_RATE = 0.6;
const FAIR_RATE = 0.4;

/** Small samples stay neutral: a colour would suggest a verdict. */
export function acceptRateColor(rate: number | null, decisions: number, minDecisions: number): string {
  if (rate === null || decisions < minDecisions) return "var(--text-secondary)";
  if (rate >= GOOD_RATE) return "var(--ok)";
  return rate >= FAIR_RATE ? "var(--warn)" : "var(--crit)";
}
