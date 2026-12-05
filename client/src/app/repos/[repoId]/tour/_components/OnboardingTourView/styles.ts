import type { CSSProperties } from "react";

/** Co-located styles for OnboardingTourView. */
export const s = {
  center: { display: "grid", placeItems: "center", minHeight: "60vh", padding: 24 } satisfies CSSProperties,
  status: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 48,
    color: "var(--text-secondary)",
    fontSize: 14,
  } satisfies CSSProperties,
  spin: { animation: "ddspin 1s linear infinite" } satisfies CSSProperties,
  error: {
    margin: "12px 0",
    padding: "10px 14px",
    borderRadius: 8,
    border: "1px solid var(--border-strong)",
    color: "var(--crit)",
    fontSize: 13,
  } satisfies CSSProperties,
};
