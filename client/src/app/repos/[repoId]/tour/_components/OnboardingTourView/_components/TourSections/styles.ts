import type { CSSProperties } from "react";

export const s = {
  stack: { display: "flex", flexDirection: "column", gap: 20 } satisfies CSSProperties,
  prose: { margin: 0, fontSize: 15, lineHeight: 1.7, color: "var(--text-secondary)" } satisfies CSSProperties,
  list: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  readingRow: { display: "flex", gap: 12, alignItems: "flex-start" } satisfies CSSProperties,
  badge: {
    width: 24,
    height: 24,
    borderRadius: 999,
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    fontSize: 12,
    fontWeight: 600,
    color: "var(--accent)",
    background: "var(--accent-soft, rgba(91,141,239,.14))",
  } satisfies CSSProperties,
  path: { fontFamily: "var(--font-mono, monospace)", fontSize: 14, wordBreak: "break-all" } satisfies CSSProperties,
  why: { fontSize: 14, color: "var(--text-muted)" } satisfies CSSProperties,
  taskTitle: { fontWeight: 600, fontSize: 14 } satisfies CSSProperties,
  taskDetail: { fontSize: 14, color: "var(--text-secondary)", margin: "2px 0" } satisfies CSSProperties,
  empty: { fontSize: 14, color: "var(--text-muted)", margin: 0 } satisfies CSSProperties,
};
