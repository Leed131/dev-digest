import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "flex", flexDirection: "column", gap: 18, maxWidth: 1180 } satisfies CSSProperties,
  sectionHead: { display: "flex", alignItems: "center", justifyContent: "space-between" } satisfies CSSProperties,
  sectionLabel: { display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--text-secondary)" } satisfies CSSProperties,
  dashLink: { fontSize: 13.5, color: "var(--text-secondary)", textDecoration: "none" } satisfies CSSProperties,
  stats: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 } satisfies CSSProperties,
  stat: { background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 10, padding: "18px 20px" } satisfies CSSProperties,
  statLabel: { fontSize: 12.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-secondary)" } satisfies CSSProperties,
  statRow: { display: "flex", alignItems: "baseline", gap: 10, marginTop: 12 } satisfies CSSProperties,
  statValue: { fontSize: 30, fontWeight: 700, letterSpacing: "-0.01em" } satisfies CSSProperties,
  statDelta: (up: boolean): CSSProperties => ({ fontSize: 14, fontWeight: 600, color: up ? "var(--ok)" : "var(--crit)" }),
  casesHead: { display: "flex", alignItems: "center", gap: 12, marginTop: 10 } satisfies CSSProperties,
  h2: { fontSize: 20, fontWeight: 700 } satisfies CSSProperties,
  passing: (all: boolean): CSSProperties => ({
    fontSize: 13.5, fontWeight: 600, padding: "3px 10px", borderRadius: 6,
    background: all ? "var(--ok-bg)" : "var(--warn-bg)", color: all ? "var(--ok)" : "var(--warn)",
  }),
  list: { display: "flex", flexDirection: "column", gap: 10 } satisfies CSSProperties,
  row: (muted: boolean): CSSProperties => ({
    display: "flex", alignItems: "center", gap: 14, padding: "14px 20px", borderRadius: 10,
    border: "1px solid var(--border)", background: "var(--bg-elevated)", opacity: muted ? 0.7 : 1,
  }),
  rowMain: { flex: 1, minWidth: 0 } satisfies CSSProperties,
  caseName: { fontSize: 15, fontWeight: 600 } satisfies CSSProperties,
  caseSub: { fontSize: 13.5, color: "var(--text-secondary)", marginTop: 3 } satisfies CSSProperties,
  chip: { fontSize: 13, fontWeight: 600, letterSpacing: "0.02em", padding: "4px 10px", borderRadius: 6, background: "var(--bg-hover)", color: "var(--text-secondary)", whiteSpace: "nowrap" } satisfies CSSProperties,
  dot: { width: 20, display: "inline-flex", justifyContent: "center", color: "var(--text-muted)", fontSize: 10, lineHeight: "20px" } satisfies CSSProperties,
} as const;
