import type { CSSProperties } from "react";

export const s = {
  card: {
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
    padding: "14px 16px 6px",
    minWidth: 0,
  } satisfies CSSProperties,
  count: {
    fontSize: 11,
    fontWeight: 700,
    color: "var(--accent-text)",
    background: "var(--accent-bg)",
    borderRadius: 4,
    padding: "1px 7px",
    marginLeft: 6,
  } satisfies CSSProperties,
  list: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8, paddingBottom: 10 } satisfies CSSProperties,
  row: { display: "flex", alignItems: "baseline", gap: 8, minWidth: 0, fontSize: 13 } satisfies CSSProperties,
  reason: { flex: 1, minWidth: 0, color: "var(--text-secondary)", lineHeight: 1.45 } satisfies CSSProperties,
} as const;
