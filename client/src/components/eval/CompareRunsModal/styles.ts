import type { CSSProperties } from "react";

export const s = {
  body: { padding: "22px 28px", display: "flex", flexDirection: "column", gap: 16 } satisfies CSSProperties,
  cards: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 18 } satisfies CSSProperties,
  card: { border: "1px solid var(--border)", borderRadius: 10, padding: "18px 20px", background: "var(--bg-surface)" } satisfies CSSProperties,
  cardLabel: { fontSize: 12.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-secondary)" } satisfies CSSProperties,
  cardRow: { display: "flex", alignItems: "baseline", gap: 10, marginTop: 14 } satisfies CSSProperties,
  before: { fontSize: 20, color: "var(--text-secondary)" } satisfies CSSProperties,
  after: { fontSize: 30, fontWeight: 700 } satisfies CSSProperties,
  delta: (good: boolean | null): CSSProperties => ({
    fontSize: 14, fontWeight: 700, color: good == null ? "var(--text-muted)" : good ? "var(--ok)" : "var(--crit)",
  }),
  sectionLabel: { display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-secondary)", marginTop: 8 } satisfies CSSProperties,
  legend: { display: "flex", alignItems: "center", gap: 6, fontSize: 14, color: "var(--text-secondary)" } satisfies CSSProperties,
  swatch: (bg: string): CSSProperties => ({ display: "inline-block", width: 14, height: 14, borderRadius: 3, background: bg }),
  diff: { border: "1px solid var(--border)", borderRadius: 10, background: "var(--bg-primary)", padding: "18px 0", fontSize: 14, lineHeight: 1.75, maxHeight: 340, overflow: "auto" } satisfies CSSProperties,
  diffLine: (kind: "same" | "add" | "del"): CSSProperties => ({
    padding: "0 22px", whiteSpace: "pre-wrap",
    background: kind === "add" ? "var(--ok-bg)" : kind === "del" ? "var(--crit-bg)" : "transparent",
    textDecoration: kind === "del" ? "line-through" : "none",
    color: kind === "del" ? "var(--text-secondary)" : "var(--text-primary)",
  }),
  dim: { padding: "0 22px", color: "var(--text-muted)" } satisfies CSSProperties,
  other: { fontSize: 14, display: "flex", flexDirection: "column", gap: 4, color: "var(--text-secondary)" } satisfies CSSProperties,
  warn: { display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 8, border: "1px solid var(--warn)", background: "var(--warn-bg)", fontSize: 14 } satisfies CSSProperties,
} as const;
