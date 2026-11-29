import type { RiskLevel } from "./helpers";

/** Risk badge colours (same tokens as the severity badges). */
export const RISK_COLORS: Record<RiskLevel, { color: string; bg: string }> = {
  high: { color: "var(--crit)", bg: "var(--crit-bg)" },
  medium: { color: "var(--warn)", bg: "var(--warn-bg)" },
  low: { color: "var(--ok)", bg: "var(--ok-bg)" },
};
