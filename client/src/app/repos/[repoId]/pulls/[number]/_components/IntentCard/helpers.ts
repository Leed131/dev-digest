import type { IntentSourceStatus } from "@devdigest/shared";

export type ConfidenceLevel = "high" | "medium" | "low";

/** Bucket the classifier's 0..1 confidence for the badge. */
export function confidenceLevel(value: number): ConfidenceLevel {
  if (value >= 0.75) return "high";
  if (value >= 0.5) return "medium";
  return "low";
}

export const CONFIDENCE_COLORS: Record<ConfidenceLevel, { color: string; bg: string }> = {
  high: { color: "var(--ok)", bg: "var(--ok-bg)" },
  medium: { color: "var(--warn)", bg: "var(--warn-bg)" },
  low: { color: "var(--crit)", bg: "var(--crit-bg)" },
};

export function sourceColors(status: IntentSourceStatus): { color: string; bg: string } {
  if (status === "ok") return { color: "var(--ok)", bg: "var(--ok-bg)" };
  if (status === "truncated") return { color: "var(--warn)", bg: "var(--warn-bg)" };
  return { color: "var(--crit)", bg: "var(--crit-bg)" };
}
