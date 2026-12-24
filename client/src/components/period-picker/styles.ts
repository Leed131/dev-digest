import type { CSSProperties } from "react";

export const s = {
  wrap: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "flex-end" },
  form: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" },
  date: {
    padding: "6px 10px",
    borderRadius: 6,
    border: "1px solid var(--border-strong)",
    background: "var(--bg-elevated)",
    color: "var(--text-primary)",
    fontSize: 13,
    colorScheme: "light dark",
  },
  dash: { color: "var(--text-muted)" },
  error: { fontSize: 12, color: "var(--crit)", flexBasis: "100%", textAlign: "right" },
} satisfies Record<string, CSSProperties>;
