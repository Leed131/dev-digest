import type { CSSProperties } from "react";

export const s = {
  picker: { display: "flex", alignItems: "center", gap: 10, marginBottom: 16, maxWidth: 360 } satisfies CSSProperties,
  label: { fontSize: 13, color: "var(--text-muted)", flexShrink: 0 } satisfies CSSProperties,
  select: { flex: 1 } satisfies CSSProperties,
} as const;
