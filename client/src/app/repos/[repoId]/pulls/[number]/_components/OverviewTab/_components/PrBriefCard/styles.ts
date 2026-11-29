import type { CSSProperties } from "react";

export const s = {
  card: {
    position: "relative",
    display: "flex",
    gap: 18,
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
    padding: "18px 20px",
  } satisfies CSSProperties,
  badgeCol: { flexShrink: 0, paddingTop: 2, minWidth: 96 } satisfies CSSProperties,
  body: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 } satisfies CSSProperties,
  headline: { fontSize: 15, fontWeight: 600, color: "var(--text-primary)", lineHeight: 1.45, paddingRight: 32 } satisfies CSSProperties,
  explanation: { fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 } satisfies CSSProperties,
  refresh: { position: "absolute", top: 12, right: 12 } satisfies CSSProperties,
  foot: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, marginTop: 10 } satisfies CSSProperties,
  status: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
