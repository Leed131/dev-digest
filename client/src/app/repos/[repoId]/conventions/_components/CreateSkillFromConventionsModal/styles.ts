import type { CSSProperties } from "react";

/** Co-located styles for CreateSkillFromConventionsModal. */
export const s = {
  body: { padding: 24 } satisfies CSSProperties,
  footer: { display: "flex", alignItems: "center", gap: 8, width: "100%" } satisfies CSSProperties,
  footerNote: { marginRight: "auto", fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  enabledRow: { display: "flex", flexDirection: "column", gap: 6, marginBottom: 16 } satisfies CSSProperties,
  enabledLabel: { fontSize: 13, fontWeight: 600, color: "var(--text-secondary)" } satisfies CSSProperties,
  hint: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
};
