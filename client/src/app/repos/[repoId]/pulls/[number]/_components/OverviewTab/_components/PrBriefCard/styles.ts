import type { CSSProperties } from "react";

/** Clamp text to `lines` lines with an ellipsis. */
const clamp = (lines: number): CSSProperties => ({
  display: "-webkit-box",
  WebkitLineClamp: lines,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
});

export const s = {
  card: {
    position: "relative",
    display: "flex",
    gap: 16,
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
    padding: "16px 18px",
  } satisfies CSSProperties,
  badgeCol: { flexShrink: 0, paddingTop: 2 } satisfies CSSProperties,
  body: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 } satisfies CSSProperties,
  headline: {
    ...clamp(2),
    fontSize: 14,
    fontWeight: 600,
    color: "var(--text-primary)",
    lineHeight: 1.45,
    paddingRight: 32,
  } satisfies CSSProperties,
  explanation: { ...clamp(2), fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.5 } satisfies CSSProperties,
  refresh: { position: "absolute", top: 10, right: 10 } satisfies CSSProperties,
  foot: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6, marginTop: 6 } satisfies CSSProperties,
  status: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
