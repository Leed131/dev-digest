import type { ContextDocType } from "@devdigest/shared";

/** Document type → chip colors (specs blue, docs green, insights amber, other grey). */
export const CONTEXT_DOC_TYPE_COLORS: Record<ContextDocType, { color: string; bg: string }> = {
  specs: { color: "var(--accent)", bg: "var(--accent-bg)" },
  docs: { color: "var(--ok)", bg: "var(--ok-bg)" },
  insights: { color: "var(--warn)", bg: "var(--warn-bg)" },
  other: { color: "var(--text-secondary)", bg: "var(--bg-hover)" },
};
