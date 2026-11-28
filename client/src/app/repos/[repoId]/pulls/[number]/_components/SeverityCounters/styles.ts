import type { CSSProperties } from "react";
import { SEV } from "@devdigest/ui";
import type { Severity } from "@devdigest/shared";

/** Co-located styles for SeverityCounters. Colors come from `SEV` only. */
export const s = {
  row: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } satisfies CSSProperties,
  /** One counter pill: outlined when idle, filled when it is the active filter,
   *  dimmed when another level is active. State never depends on hover. */
  pill: (level: Severity, state: "idle" | "active" | "muted"): CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    padding: "4px 12px",
    borderRadius: 99,
    border: `1.5px solid ${SEV[level].c}`,
    background: state === "active" ? SEV[level].c : "transparent",
    color: state === "active" ? "#fff" : SEV[level].c,
    opacity: state === "muted" ? 0.45 : 1,
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    whiteSpace: "nowrap",
    cursor: "pointer",
    fontFamily: "inherit",
  }),
} as const;
