import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0, maxWidth: "100%" } satisfies CSSProperties,
  link: {
    display: "block",
    minWidth: 0,
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    textAlign: "left",
    padding: 0,
    border: "none",
    background: "none",
    cursor: "pointer",
    fontSize: 12,
    color: "var(--accent-text)",
  } satisfies CSSProperties,
} as const;
