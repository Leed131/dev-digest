import type { CSSProperties } from "react";

export const s = {
  meta: { display: "inline-flex", alignItems: "center", gap: 8 } satisfies CSSProperties,
  body: { fontSize: 14, lineHeight: 1.6 } satisfies CSSProperties,
} as const;
