import type { CSSProperties } from "react";

export const s = {
  page: { padding: "28px 40px 48px", maxWidth: 1480, margin: "0 auto", display: "flex", flexDirection: "column", gap: 20 } satisfies CSSProperties,
  back: { display: "inline-flex", alignItems: "center", gap: 6, color: "var(--text-secondary)", fontSize: 15, fontWeight: 600, textDecoration: "none", width: "fit-content" } satisfies CSSProperties,
  header: { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 20 } satisfies CSSProperties,
  titleRow: { display: "flex", alignItems: "center", gap: 12 } satisfies CSSProperties,
  h1: { fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" } satisfies CSSProperties,
  modelChip: { fontSize: 13, padding: "3px 9px", borderRadius: 6, border: "1px solid var(--border-strong)", color: "var(--text-muted)" } satisfies CSSProperties,
  subtitle: { fontSize: 15, color: "var(--text-secondary)", marginTop: 6 } satisfies CSSProperties,
  actions: { display: "flex", gap: 10 } satisfies CSSProperties,
  banner: (warn: boolean): CSSProperties => ({
    display: "flex", alignItems: "center", gap: 10, padding: "14px 18px", borderRadius: 10, fontSize: 15,
    border: `1px solid ${warn ? "var(--warn)" : "var(--ok)"}`, background: warn ? "var(--warn-bg)" : "var(--ok-bg)",
    color: "var(--text-secondary)",
  }),
  cards: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 } satisfies CSSProperties,
  chartCard: { background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 10, padding: "18px 22px" } satisfies CSSProperties,
  chartHead: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 } satisfies CSSProperties,
  section: { display: "inline-flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--text-secondary)" } satisfies CSSProperties,
  legend: { display: "flex", gap: 18, fontSize: 14, color: "var(--text-secondary)" } satisfies CSSProperties,
  legendItem: { display: "inline-flex", alignItems: "center", gap: 6 } satisfies CSSProperties,
  legendLine: (c: string): CSSProperties => ({ width: 14, height: 3, borderRadius: 2, background: c, display: "inline-block" }),
  breaks: { display: "flex", alignItems: "center", gap: 6, marginTop: 8, fontSize: 12.5, color: "var(--warn)" } satisfies CSSProperties,
  runsHead: { display: "flex", alignItems: "center", gap: 14, marginTop: 6 } satisfies CSSProperties,
  dim: { fontSize: 14, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
