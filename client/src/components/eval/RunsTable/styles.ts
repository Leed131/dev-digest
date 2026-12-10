import type { CSSProperties } from "react";

export const s = {
  card: { background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" } satisfies CSSProperties,
  grid: (agent: boolean, selectable: boolean): CSSProperties => ({
    display: "grid",
    alignItems: "center",
    columnGap: 18,
    gridTemplateColumns: selectable
      ? "28px 170px 70px 1fr 1fr 1fr 64px 70px"
      : agent
        ? "200px 150px 60px 1fr 1fr 1fr 56px"
        : "150px 60px 1fr 1fr 1fr 56px",
  }),
  head: { fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-muted)" } satisfies CSSProperties,
  row: (sel: boolean): CSSProperties => ({
    padding: "14px 22px",
    borderBottom: "1px solid var(--border)",
    background: sel ? "var(--bg-hover)" : "transparent",
    fontSize: 14,
  }),
  agentBtn: { background: "none", border: "none", padding: 0, textAlign: "left", color: "var(--text-primary)", fontWeight: 600, fontSize: 14, cursor: "pointer" } satisfies CSSProperties,
  date: { color: "var(--text-secondary)", fontSize: 13.5 } satisfies CSSProperties,
  version: { color: "var(--accent)", fontSize: 14 } satisfies CSSProperties,
  dim: { color: "var(--text-muted)", fontSize: 12 } satisfies CSSProperties,
  pass: { fontWeight: 700, fontSize: 14.5 } satisfies CSSProperties,
  status: (st: string): CSSProperties => ({
    display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13,
    color: st === "running" ? "var(--accent)" : "var(--crit)",
  }),
  spin: { animation: "ddspin 1s linear infinite" } satisfies CSSProperties,
} as const;
