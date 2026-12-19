import type { CSSProperties } from "react";
import { DROPDOWN_WIDTH } from "./constants";

/** Co-located styles for RunReviewDropdown + AgentPickerPanel. */
export const s = {
  root: { position: "relative", display: "inline-flex", alignItems: "center", gap: 10 },
  compare: { fontSize: 12.5, color: "var(--accent)", textDecoration: "none", whiteSpace: "nowrap" },
  panel: {
    position: "absolute",
    top: "calc(100% + 6px)",
    right: 0,
    zIndex: 50,
    width: DROPDOWN_WIDTH,
    background: "var(--bg-elevated)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    boxShadow: "0 8px 24px rgba(0,0,0,.25)",
    padding: 10,
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  warning: { display: "flex", gap: 6, alignItems: "center", fontSize: 12, color: "var(--warn)" },
  heading: { fontSize: 12, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.4 },
  list: { display: "flex", flexDirection: "column", gap: 6, maxHeight: 280, overflowY: "auto" },
  row: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 },
  agentLabel: { display: "flex", flexDirection: "column", minWidth: 0 },
  agentName: { fontSize: 13, color: "var(--text-primary)" },
  agentHint: { fontSize: 11.5, color: "var(--text-muted)" },
  duration: { fontSize: 11.5, color: "var(--text-muted)", whiteSpace: "nowrap" },
  cap: { fontSize: 11.5, color: "var(--text-muted)" },
  footer: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, paddingTop: 4, borderTop: "1px solid var(--border)" },
  link: { background: "none", border: "none", padding: 0, fontSize: 12.5, color: "var(--text-secondary)", cursor: "pointer" },
} satisfies Record<string, CSSProperties>;
