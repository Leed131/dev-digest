import type { CSSProperties } from "react";

export const s = {
  page: { padding: "32px 40px 48px", maxWidth: 1340, margin: "0 auto" } satisfies CSSProperties,
  header: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 20, marginBottom: 12 } satisfies CSSProperties,
  h1: { fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" } satisfies CSSProperties,
  subtitle: { fontSize: 15, color: "var(--text-secondary)", marginTop: 6 } satisfies CSSProperties,
  section: { display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--text-secondary)", margin: "8px 0 12px" } satisfies CSSProperties,
  agents: { display: "flex", flexDirection: "column", gap: 10 } satisfies CSSProperties,
  agentRow: {
    display: "flex", alignItems: "center", gap: 18, width: "100%", textAlign: "left", padding: "16px 22px",
    borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-elevated)", color: "inherit", cursor: "pointer",
  } satisfies CSSProperties,
  agentIcon: { width: 40, height: 40, borderRadius: 9, display: "grid", placeItems: "center", background: "var(--accent-bg)", color: "var(--accent)", flexShrink: 0 } satisfies CSSProperties,
  agentMain: { flex: 1, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 } satisfies CSSProperties,
  agentTitle: { display: "flex", alignItems: "center", gap: 10 } satisfies CSSProperties,
  agentName: { fontSize: 17, fontWeight: 700 } satisfies CSSProperties,
  modelChip: { fontSize: 12.5, padding: "2px 8px", borderRadius: 5, border: "1px solid var(--border-strong)", color: "var(--text-muted)" } satisfies CSSProperties,
  agentSub: { fontSize: 13.5, color: "var(--text-secondary)" } satisfies CSSProperties,
  spark: { width: 96, display: "flex", justifyContent: "center" } satisfies CSSProperties,
  metric: { width: 96, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 } satisfies CSSProperties,
  metricLabel: { fontSize: 11.5, fontWeight: 700, letterSpacing: "0.1em", color: "var(--text-muted)" } satisfies CSSProperties,
  metricValue: { fontSize: 23, fontWeight: 700 } satisfies CSSProperties,
} as const;
