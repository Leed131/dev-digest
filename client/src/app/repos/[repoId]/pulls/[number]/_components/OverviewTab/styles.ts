import type { CSSProperties } from "react";

export const s = {
  stack: { display: "flex", flexDirection: "column", gap: 22 } satisfies CSSProperties,
  /** Intent | Blast radius: two equal columns that wrap on narrow screens. */
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: 16,
  } satisfies CSSProperties,
  cell: { minWidth: 0, display: "flex", flexDirection: "column" } satisfies CSSProperties,
  /** Equal-height boxes; long content scrolls inside. */
  box: { height: 360, overflowY: "auto", borderRadius: 8 } satisfies CSSProperties,
  placeholder: {
    height: "100%",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: 8,
    padding: "16px 18px",
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
  } satisfies CSSProperties,
  placeholderTitle: { fontSize: 13.5, fontWeight: 600, color: "var(--text-secondary)" } satisfies CSSProperties,
  placeholderBody: { fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.5 } satisfies CSSProperties,
  descriptionBox: {
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
    padding: 18,
    fontSize: 14,
    color: "var(--text-secondary)",
    whiteSpace: "pre-wrap",
    lineHeight: 1.55,
  } satisfies CSSProperties,
} as const;
