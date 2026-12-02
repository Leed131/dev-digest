import type { CSSProperties } from "react";

export const s = {
  stack: { display: "flex", flexDirection: "column", gap: 22 } satisfies CSSProperties,
  /** Intent | Blast radius: two equal columns that wrap on narrow screens. */
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: 16,
  } satisfies CSSProperties,
  cell: { minWidth: 0, display: "flex", flexDirection: "column" } satisfies CSSProperties,
  /** Equal-height boxes; long content scrolls inside. */
  box: { height: 360, overflowY: "auto", borderRadius: 8 } satisfies CSSProperties,
} as const;
