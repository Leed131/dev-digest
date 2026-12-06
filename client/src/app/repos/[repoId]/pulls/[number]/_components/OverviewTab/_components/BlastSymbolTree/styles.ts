import type { CSSProperties } from "react";

const chip = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "3px 8px",
  borderRadius: 5,
  fontSize: 12,
} satisfies CSSProperties;

export const s = {
  head: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "7px 10px",
    background: "var(--bg-surface)",
    border: "none",
    borderRadius: 6,
    cursor: "pointer",
    textAlign: "left",
    color: "var(--text-primary)",
    fontSize: 13,
  } satisfies CSSProperties,
  chevron: { display: "inline-flex", color: "var(--text-muted)" } satisfies CSSProperties,
  symbolIcon: { display: "inline-flex", color: "var(--accent)" } satisfies CSSProperties,
  name: { fontWeight: 700 } satisfies CSSProperties,
  spacer: { flex: 1 } satisfies CSSProperties,
  count: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  body: { padding: "8px 0 4px 18px", display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  callers: {
    listStyle: "none",
    margin: 0,
    padding: "0 0 0 10px",
    borderLeft: "1px solid var(--border)",
    display: "flex",
    flexDirection: "column",
    gap: 5,
  } satisfies CSSProperties,
  caller: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: 12.5,
    color: "var(--text-secondary)",
  } satisfies CSSProperties,
  link: { color: "var(--text-secondary)", textDecoration: "none" } satisfies CSSProperties,
  chips: { display: "flex", gap: 6, flexWrap: "wrap", paddingLeft: 10 } satisfies CSSProperties,
  endpointChip: { ...chip, background: "var(--accent-bg)", color: "var(--accent-text)" } satisfies CSSProperties,
  cronChip: { ...chip, background: "var(--warn-bg)", color: "var(--warn)" } satisfies CSSProperties,
} as const;
