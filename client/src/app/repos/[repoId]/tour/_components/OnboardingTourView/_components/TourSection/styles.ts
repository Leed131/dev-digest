import type { CSSProperties } from "react";

export const s = {
  card: {
    background: "var(--bg-elevated)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "0 20px 18px",
    scrollMarginTop: 16,
  } satisfies CSSProperties,
  heading: { margin: 0 } satisfies CSSProperties,
  toggle: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "18px 0 14px",
    background: "transparent",
    border: "none",
    color: "var(--text-primary)",
    fontSize: 17,
    fontWeight: 600,
    textAlign: "left",
    cursor: "pointer",
  } satisfies CSSProperties,
  iconBox: {
    width: 32,
    height: 32,
    display: "grid",
    placeItems: "center",
    borderRadius: 8,
    background: "var(--accent-soft, rgba(91,141,239,.14))",
    color: "var(--accent)",
    flexShrink: 0,
  } satisfies CSSProperties,
  title: { flex: 1 } satisfies CSSProperties,
  chevron: (open: boolean): CSSProperties => ({
    color: "var(--text-muted)",
    transform: open ? "rotate(180deg)" : "none",
    transition: "transform .12s",
  }),
  body: { display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  grounded: { marginTop: 4, fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
};
