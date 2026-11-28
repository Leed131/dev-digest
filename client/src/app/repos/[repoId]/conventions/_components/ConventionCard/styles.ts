import type { CSSProperties } from "react";
import type { ConventionStatus } from "@devdigest/shared";

/** Co-located styles for ConventionCard. */
export const s = {
  card: (status: ConventionStatus): CSSProperties => ({
    border: `1px solid ${status === "accepted" ? "var(--ok)" : "var(--border)"}`,
    borderRadius: 12,
    background: "var(--bg-elevated)",
    padding: 18,
    display: "flex",
    flexDirection: "column",
    gap: 12,
    opacity: status === "rejected" ? 0.6 : 1,
  }),
  head: { display: "flex", alignItems: "flex-start", gap: 12 } satisfies CSSProperties,
  ruleCol: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  rule: { fontSize: 15, fontWeight: 600, lineHeight: 1.45, color: "var(--text-primary)" } satisfies CSSProperties,
  tags: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } satisfies CSSProperties,
  actions: { display: "flex", gap: 8, flexShrink: 0 } satisfies CSSProperties,
  editBox: { display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  editActions: { display: "flex", gap: 8 } satisfies CSSProperties,
  evidence: {
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-base)",
    overflow: "hidden",
  } satisfies CSSProperties,
  evidenceHead: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 12px",
    borderBottom: "1px solid var(--border)",
    fontSize: 12.5,
    color: "var(--text-secondary)",
    textDecoration: "none",
  } satisfies CSSProperties,
  snippet: { margin: 0, padding: "10px 12px", fontSize: 12.5, overflowX: "auto", whiteSpace: "pre" } satisfies CSSProperties,
  confidenceRow: { display: "flex", alignItems: "center", gap: 12 } satisfies CSSProperties,
  confidenceBar: { width: 140 } satisfies CSSProperties,
  confidenceLabel: { fontSize: 12.5, color: "var(--text-muted)" } satisfies CSSProperties,
};
