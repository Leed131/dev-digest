import type { CSSProperties } from "react";

export const s = {
  list: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  row: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    padding: "10px 14px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: "var(--bg-base, rgba(0,0,0,.25))",
  } satisfies CSSProperties,
  num: { width: 14, fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  command: { flex: 1, minWidth: 0, fontFamily: "var(--font-mono, monospace)", fontSize: 14, wordBreak: "break-all" } satisfies CSSProperties,
  note: { color: "var(--text-muted)" } satisfies CSSProperties,
};
