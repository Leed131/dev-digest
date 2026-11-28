import type { CSSProperties } from "react";

/** Co-located styles for ConventionsView. */
export const s = {
  container: { padding: "28px 32px", display: "flex", flexDirection: "column", gap: 20, maxWidth: 1180 } satisfies CSSProperties,
  header: { display: "flex", alignItems: "flex-start", gap: 16, flexWrap: "wrap" } satisfies CSSProperties,
  titleCol: { flex: 1, minWidth: 280, display: "flex", flexDirection: "column", gap: 6 } satisfies CSSProperties,
  h1: { margin: 0, fontSize: 26, fontWeight: 700 } satisfies CSSProperties,
  subtitle: { margin: 0, fontSize: 14, color: "var(--text-secondary)" } satisfies CSSProperties,
  actions: { display: "flex", alignItems: "center", gap: 10 } satisfies CSSProperties,
  count: { fontSize: 13.5, color: "var(--text-muted)" } satisfies CSSProperties,
  list: { display: "flex", flexDirection: "column", gap: 16 } satisfies CSSProperties,
  error: {
    border: "1px solid var(--crit)",
    borderRadius: 8,
    padding: "10px 14px",
    color: "var(--crit)",
    fontSize: 13,
  } satisfies CSSProperties,
};
