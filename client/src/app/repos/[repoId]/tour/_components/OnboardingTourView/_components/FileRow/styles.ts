import type { CSSProperties } from "react";

export const s = {
  row: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "10px 14px",
    borderRadius: 8,
    background: "var(--bg-hover, rgba(255,255,255,.03))",
    fontSize: 14,
  } satisfies CSSProperties,
  icon: { color: "var(--text-muted)", flexShrink: 0 } satisfies CSSProperties,
  text: { flex: 1, minWidth: 0 } satisfies CSSProperties,
  path: { fontFamily: "var(--font-mono, monospace)", color: "var(--text-primary)", wordBreak: "break-all" } satisfies CSSProperties,
  reason: { color: "var(--text-secondary)" } satisfies CSSProperties,
  open: {
    padding: "5px 12px",
    borderRadius: 6,
    border: "1px solid var(--border-strong)",
    color: "var(--text-primary)",
    textDecoration: "none",
    fontSize: 13,
    flexShrink: 0,
  } satisfies CSSProperties,
};
