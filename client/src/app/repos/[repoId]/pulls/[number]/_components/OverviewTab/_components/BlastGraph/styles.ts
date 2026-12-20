import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "flex", flexDirection: "column", gap: 10 } satisfies CSSProperties,
  svg: { width: "100%", height: "auto", display: "block" } satisfies CSSProperties,
  edge: { fill: "none", stroke: "var(--border-strong)", strokeWidth: 1.5, opacity: 0.8 } satisfies CSSProperties,
  nodeNeutral: { fill: "var(--bg-surface)", stroke: "var(--border-strong)", strokeWidth: 1 } satisfies CSSProperties,
  nodeAccent: { fill: "var(--bg-surface)", stroke: "var(--accent)", strokeWidth: 1.5 } satisfies CSSProperties,
  nodeMore: { fill: "none", stroke: "var(--border-strong)", strokeWidth: 1, strokeDasharray: "4 3" } satisfies CSSProperties,
  text: { fill: "var(--text-primary)", fontSize: 12 } satisfies CSSProperties,
  textMuted: { fill: "var(--text-muted)", fontSize: 12 } satisfies CSSProperties,
  legend: { display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  legendItem: { display: "inline-flex", alignItems: "center", gap: 6 } satisfies CSSProperties,
  dot: (color: string): CSSProperties => ({ width: 8, height: 8, borderRadius: "50%", background: color }),
  empty: { fontSize: 13, color: "var(--text-muted)", margin: 0 } satisfies CSSProperties,
} as const;
