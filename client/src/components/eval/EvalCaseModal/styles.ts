import type { CSSProperties } from "react";

export const s = {
  grid: { display: "grid", gridTemplateColumns: "1fr 1fr", minHeight: 460 } satisfies CSSProperties,
  left: { padding: "20px 24px", borderRight: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 10, minWidth: 0 } satisfies CSSProperties,
  right: { padding: "20px 24px", display: "flex", flexDirection: "column", gap: 12, minWidth: 0 } satisfies CSSProperties,
  label: { fontSize: 14, fontWeight: 600, color: "var(--text-secondary)" } satisfies CSSProperties,
  req: { color: "var(--crit)", marginLeft: 3 } satisfies CSSProperties,
  input: {
    width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid var(--border-strong)",
    background: "var(--bg-surface)", color: "var(--text-primary)", fontSize: 14,
  } satisfies CSSProperties,
  tabs: { display: "flex", gap: 4, borderBottom: "1px solid var(--border)", marginTop: 6 } satisfies CSSProperties,
  tab: (on: boolean): CSSProperties => ({
    padding: "8px 14px", fontSize: 14, fontWeight: on ? 600 : 500, background: "none", border: "none",
    borderBottom: `2px solid ${on ? "var(--accent)" : "transparent"}`, color: on ? "var(--text-primary)" : "var(--text-secondary)",
    cursor: "pointer",
  }),
  diffBox: { flex: 1, overflow: "auto", fontSize: 12.5, lineHeight: 1.6, minHeight: 260, maxHeight: 360 } satisfies CSSProperties,
  diffLine: (sign: string): CSSProperties => ({
    whiteSpace: "pre", padding: "0 8px",
    background: sign === "+" ? "var(--ok-bg)" : sign === "-" ? "var(--crit-bg)" : "transparent",
    color: sign === "@" ? "var(--accent)" : "var(--text-primary)",
  }),
  textarea: {
    width: "100%", flex: 1, minHeight: 260, resize: "vertical", fontSize: 12.5, lineHeight: 1.6, padding: 12,
    borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg-primary)", color: "var(--text-primary)",
  } satisfies CSSProperties,
  hint: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  rightHead: { display: "flex", alignItems: "center", gap: 10 } satisfies CSSProperties,
  badge: (ok: boolean): CSSProperties => ({
    display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600, padding: "2px 8px", borderRadius: 6,
    background: ok ? "var(--ok-bg)" : "var(--crit-bg)", color: ok ? "var(--ok)" : "var(--crit)",
  }),
  banner: (tone: "ok" | "crit" | "warn" | "muted"): CSSProperties => ({
    display: "flex", alignItems: "center", gap: 8, padding: "12px 14px", borderRadius: 8, fontSize: 13.5,
    border: `1px solid ${tone === "muted" ? "var(--border)" : `var(--${tone})`}`,
    background: tone === "muted" ? "var(--bg-surface)" : `var(--${tone}-bg)`,
  }),
  footer: { display: "flex", alignItems: "center", gap: 10 } satisfies CSSProperties,
  toggleRow: { display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--text-secondary)", marginRight: "auto" } satisfies CSSProperties,
  metaRow: { display: "grid", gridTemplateColumns: "120px 1fr", gap: 8, fontSize: 13.5, padding: "6px 0" } satisfies CSSProperties,
  muted: { color: "var(--text-muted)" } satisfies CSSProperties,
  error: { color: "var(--crit)", fontSize: 13 } satisfies CSSProperties,
} as const;
