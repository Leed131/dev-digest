import type { CSSProperties } from "react";

export const s = {
  nav: { position: "sticky", top: 24, alignSelf: "flex-start", width: 200, flexShrink: 0 } satisfies CSSProperties,
  label: { fontSize: 11, letterSpacing: 0.6, fontWeight: 600, color: "var(--text-muted)", margin: "0 0 12px 14px" } satisfies CSSProperties,
  list: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" } satisfies CSSProperties,
  link: (active: boolean): CSSProperties => ({
    display: "block",
    padding: "8px 14px",
    fontSize: 14,
    textDecoration: "none",
    color: active ? "var(--text-primary)" : "var(--text-secondary)",
    fontWeight: active ? 600 : 400,
    borderLeft: `2px solid ${active ? "var(--accent)" : "transparent"}`,
  }),
};
