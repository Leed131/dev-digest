import type { CSSProperties } from "react";

const card: CSSProperties = {
  background: "var(--bg-elevated)",
  border: "1px solid var(--border)",
  borderRadius: 9,
};

export const s = {
  container: { padding: "36px 32px 44px", maxWidth: 1200, margin: "0 auto" },
  header: { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, marginBottom: 24, flexWrap: "wrap" },
  h1: { fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" },
  subtitle: { fontSize: 15, color: "var(--text-secondary)", marginTop: 6 },
  cards: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 18, marginBottom: 28 },
  card: { ...card, padding: 22, minHeight: 176, display: "flex", flexDirection: "column", minWidth: 0 },
  cardLabel: {
    fontSize: 12,
    fontWeight: 600,
    color: "var(--text-muted)",
    letterSpacing: "0.06em",
    textTransform: "uppercase",
  },
  cardValue: { fontSize: 34, fontWeight: 700, letterSpacing: "-0.02em", marginTop: 14 },
  cardNote: { fontSize: 12, color: "var(--text-muted)", marginTop: "auto", paddingTop: 10, lineHeight: 1.5 },
  tableWrap: { ...card, overflowX: "auto", marginBottom: 12 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 14 },
  caption: { position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" },
  th: { textAlign: "left", padding: "14px 16px", background: "var(--bg-surface)", whiteSpace: "nowrap" },
  sortButton: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    padding: 0,
    border: "none",
    background: "none",
    cursor: "pointer",
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--text-muted)",
  },
  row: { borderTop: "1px solid var(--border)" },
  td: { padding: "14px 16px", verticalAlign: "middle", whiteSpace: "nowrap" },
  agentCell: { display: "flex", alignItems: "center", gap: 12 },
  agentName: { fontWeight: 600, fontSize: 15 },
  expand: { display: "inline-flex", padding: 2, border: "none", background: "none", color: "var(--text-muted)", cursor: "pointer" },
  muted: { color: "var(--text-muted)" },
  accept: { display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600, marginRight: 8 },
  view: { color: "var(--text-secondary)" },
  detail: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "14px 24px",
    padding: "16px 20px 18px 54px",
    background: "var(--bg-surface)",
    whiteSpace: "normal",
  },
  detailLabel: { fontSize: 12, color: "var(--text-muted)", marginBottom: 4 },
  tableNote: { fontSize: 12, color: "var(--text-muted)", marginBottom: 28 },
  breakdown: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 20 },
  breakdownCard: { ...card, padding: 22, minWidth: 0 },
  breakdownTitle: { fontSize: 14, fontWeight: 600, color: "var(--text-muted)", marginBottom: 16 },
  breakdownTotal: { marginTop: 14, fontSize: 13, color: "var(--text-secondary)" },
  costNotes: { fontSize: 13, color: "var(--text-muted)", lineHeight: 1.6, marginTop: 14 },
} satisfies Record<string, CSSProperties>;

export function agentIcon(color: string): CSSProperties {
  return {
    width: 34,
    height: 34,
    borderRadius: 8,
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    color,
    background: `color-mix(in srgb, ${color} 15%, transparent)`,
  };
}
