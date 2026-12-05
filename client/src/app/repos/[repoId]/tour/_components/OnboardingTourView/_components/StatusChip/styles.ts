import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 12.5 } satisfies CSSProperties,
  chip: (ready: boolean): CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "3px 10px",
    borderRadius: 999,
    fontWeight: 600,
    border: `1px solid ${ready ? "var(--accent)" : "var(--border-strong)"}`,
    color: ready ? "var(--accent)" : "var(--text-secondary)",
  }),
  detail: { color: "var(--text-muted)" } satisfies CSSProperties,
};
