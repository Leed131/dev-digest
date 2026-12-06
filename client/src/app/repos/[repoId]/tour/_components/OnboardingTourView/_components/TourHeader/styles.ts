import type { CSSProperties } from "react";

export const s = {
  row: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 } satisfies CSSProperties,
  title: { margin: 0, fontSize: 30, fontWeight: 700, letterSpacing: "-0.02em" } satisfies CSSProperties,
  repo: { color: "var(--accent)", fontFamily: "var(--font-mono, monospace)" } satisfies CSSProperties,
  meta: { margin: "8px 0 0", fontSize: 14, color: "var(--text-muted)" } satisfies CSSProperties,
  actions: { display: "flex", gap: 8, flexShrink: 0 } satisfies CSSProperties,
};
