import type { AgentLook } from "./helpers";

/** Icon and colour for well-known reviewer kinds, as in the design. */
export const SPECIALTIES: (AgentLook & { match: RegExp })[] = [
  { match: /secur/i, icon: "Shield", color: "#ef4444" },
  { match: /perf/i, icon: "Zap", color: "#f59e0b" },
  { match: /mentor|custom/i, icon: "Lightbulb", color: "#3b82f6" },
];

/** Colours for every other agent; also the palette of the by-model donut. */
export const MODEL_COLORS = ["#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899", "#14b8a6", "#ef4444", "#84cc16"];
export const FALLBACK_COLORS = ["#10b981", "#8b5cf6", "#ec4899", "#14b8a6", "#84cc16", "#f97316", "#3b82f6", "#f59e0b"];

export const DELETED_LOOK: AgentLook = { icon: "Trash", color: "#6b7280" };
