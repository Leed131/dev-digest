import type { CSSProperties } from "react";

export const s = {
  stack: { display: "flex", flexDirection: "column", gap: 22 } satisfies CSSProperties,
  top: { position: "relative", display: "flex", flexDirection: "column", gap: 12 } satisfies CSSProperties,
  refresh: (shifted: boolean): CSSProperties => ({ position: "absolute", top: 10, right: shifted ? 92 : 10, zIndex: 1 }),
  card: {
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
    padding: "14px 18px",
    display: "flex",
    flexDirection: "column",
    gap: 10,
  } satisfies CSSProperties,
  summary: { margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--text-primary)" } satisfies CSSProperties,
  foot: { display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", justifyContent: "flex-end" } satisfies CSSProperties,
  muted: { fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.5 } satisfies CSSProperties,
  title: { fontSize: 14, fontWeight: 600, color: "var(--text-secondary)" } satisfies CSSProperties,
  notice: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
    fontSize: 12.5,
    color: "var(--warn)",
    background: "var(--warn-bg)",
    borderRadius: 6,
    padding: "6px 10px",
  } satisfies CSSProperties,
  error: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
    fontSize: 12.5,
    color: "var(--crit)",
    background: "var(--crit-bg)",
    borderRadius: 6,
    padding: "6px 10px",
  } satisfies CSSProperties,
  skeleton: { display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  /** Intent | Blast radius: two equal columns that wrap on narrow screens. */
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: 16,
  } satisfies CSSProperties,
  cell: { minWidth: 0, display: "flex", flexDirection: "column" } satisfies CSSProperties,
  /** Equal-height boxes; the blast map grows instead of hiding endpoints in a scroll. */
  box: { flex: 1, minHeight: 360, borderRadius: 8, display: "flex", flexDirection: "column", gap: 4 } satisfies CSSProperties,
  grow: { flex: 1, display: "flex", flexDirection: "column" } satisfies CSSProperties,
} as const;
