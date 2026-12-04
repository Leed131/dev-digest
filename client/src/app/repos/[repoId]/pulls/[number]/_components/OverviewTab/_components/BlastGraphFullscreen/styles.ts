import type { CSSProperties } from "react";
import type { ColumnKind } from "./helpers";

/** Stroke / header colour per column (instructor's palette: symbol, caller, endpoint, cron). */
export const COLUMN_COLOR: Record<ColumnKind, string> = {
  symbol: "var(--accent)",
  caller: "var(--border-strong)",
  endpoint: "var(--ok)",
  cron: "var(--warn)",
};

export const HEADER_COLOR: Record<ColumnKind, string> = {
  symbol: "var(--accent-text)",
  caller: "var(--text-muted)",
  endpoint: "var(--ok)",
  cron: "var(--warn)",
};

export const s = {
  body: { padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16, minHeight: "60vh" } satisfies CSSProperties,
  scroll: { flex: 1, overflow: "auto", display: "flex", justifyContent: "center" } satisfies CSSProperties,
  svg: { display: "block", flexShrink: 0 } satisfies CSSProperties,
  hint: { fontSize: 12, color: "var(--text-muted)", margin: 0 } satisfies CSSProperties,
  header: (kind: ColumnKind): CSSProperties => ({
    fill: HEADER_COLOR[kind],
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.08em",
  }),
  edge: (active: boolean, dim: boolean): CSSProperties => ({
    fill: "none",
    stroke: active ? "var(--accent)" : "var(--border-strong)",
    strokeWidth: active ? 2 : 1.25,
    opacity: dim ? 0.12 : active ? 1 : 0.7,
    transition: "opacity .12s, stroke .12s",
  }),
  node: (dimOpacity: number | null): CSSProperties => ({
    cursor: "pointer",
    opacity: dimOpacity ?? 1,
    transition: "opacity .12s",
    outline: "none",
  }),
  rect: (kind: ColumnKind, active: boolean): CSSProperties => ({
    fill: "var(--bg-surface)",
    stroke: COLUMN_COLOR[kind],
    strokeWidth: active ? 2.25 : 1.25,
  }),
  label: { fill: "var(--text-primary)", fontSize: 12.5, fontWeight: 600 } satisfies CSSProperties,
  sub: { fill: "var(--text-muted)", fontSize: 11 } satisfies CSSProperties,
  legend: { display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  legendItem: { display: "inline-flex", alignItems: "center", gap: 8 } satisfies CSSProperties,
  swatch: (color: string): CSSProperties => ({ width: 11, height: 11, borderRadius: 3, border: `1.5px solid ${color}` }),
  empty: { fontSize: 13, color: "var(--text-muted)", margin: 0 } satisfies CSSProperties,
} as const;
