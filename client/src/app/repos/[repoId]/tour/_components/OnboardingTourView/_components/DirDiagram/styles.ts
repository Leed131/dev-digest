import type { CSSProperties } from "react";

export const s = {
  box: {
    border: "1px solid var(--border)",
    borderRadius: 10,
    background: "var(--bg-base, rgba(0,0,0,.25))",
    padding: 20,
    overflowX: "auto",
  } satisfies CSSProperties,
  cols: { display: "flex", alignItems: "center", justifyContent: "center", gap: 14, minWidth: "min-content" } satisfies CSSProperties,
  col: { display: "flex", flexDirection: "column", gap: 14 } satisfies CSSProperties,
  node: {
    padding: "8px 14px",
    borderRadius: 8,
    border: "1px solid var(--accent)",
    fontFamily: "var(--font-mono, monospace)",
    fontSize: 13,
    whiteSpace: "nowrap",
    textAlign: "center",
  } satisfies CSSProperties,
  arrow: { color: "var(--text-muted)", fontSize: 16 } satisfies CSSProperties,
  edges: {
    listStyle: "none",
    margin: "14px 0 0",
    padding: 0,
    display: "flex",
    flexWrap: "wrap",
    gap: "4px 16px",
    fontFamily: "var(--font-mono, monospace)",
    fontSize: 12,
    color: "var(--text-muted)",
  } satisfies CSSProperties,
};
