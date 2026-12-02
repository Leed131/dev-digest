import type { CSSProperties } from "react";

export const s = {
  card: {
    minHeight: "100%",
    boxSizing: "border-box",
    padding: "14px 16px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: "var(--bg-elevated)",
    display: "flex",
    flexDirection: "column",
    gap: 12,
  } satisfies CSSProperties,
  muted: { fontSize: 13, color: "var(--text-muted)", margin: 0, lineHeight: 1.5 } satisfies CSSProperties,
  error: { fontSize: 13, color: "var(--crit)", margin: 0 } satisfies CSSProperties,
  stats: { display: "flex", gap: 20, flexWrap: "wrap" } satisfies CSSProperties,
  stat: { display: "flex", flexDirection: "column", gap: 2 } satisfies CSSProperties,
  statValue: { fontSize: 20, fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.1 } satisfies CSSProperties,
  statLabel: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--text-muted)",
  } satisfies CSSProperties,
  degraded: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" } satisfies CSSProperties,
  degradedReason: { fontSize: 12.5, color: "var(--text-secondary)", flex: 1, minWidth: 160 } satisfies CSSProperties,
  tree: { display: "flex", flexDirection: "column", gap: 6 } satisfies CSSProperties,
  sectionLabel: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--text-muted)",
    marginBottom: 4,
  } satisfies CSSProperties,
  chips: { display: "flex", gap: 6, flexWrap: "wrap" } satisfies CSSProperties,
} as const;
