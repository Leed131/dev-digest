import type { CSSProperties } from "react";

export const s = {
  wrap: { maxWidth: 760 } satisfies CSSProperties,
  picker: { display: "flex", alignItems: "center", gap: 10, marginBottom: 16, maxWidth: 360 } satisfies CSSProperties,
  pickerLabel: { fontSize: 13, color: "var(--text-muted)", flexShrink: 0 } satisfies CSSProperties,
  pickerSelect: { flex: 1 } satisfies CSSProperties,
  center: { textAlign: "center", fontSize: 13 } satisfies CSSProperties,
} as const;
