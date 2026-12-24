import type { CSSProperties } from "react";

export const s = {
  root: { padding: 24, maxWidth: 980, display: "flex", flexDirection: "column", gap: 26 },
  pickerRow: { display: "flex", justifyContent: "flex-end" },
  cards: { display: "flex", gap: 14, flexWrap: "wrap" },
  outcomes: { display: "flex", gap: 24, flexWrap: "wrap", fontSize: 14 },
  outcome: { display: "flex", alignItems: "center", gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 99 },
  strong: { fontWeight: 600 },
  muted: { color: "var(--text-muted)" },
  trend: { display: "flex", alignItems: "center", gap: 16, fontSize: 13, color: "var(--text-muted)" },
  note: { fontSize: 13, color: "var(--text-muted)", lineHeight: 1.5, marginTop: 12 },
} satisfies Record<string, CSSProperties>;
