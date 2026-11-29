import type { SmartDiffRole } from "@devdigest/shared";

/** Groups that start collapsed; the others follow the FileCard auto-expand rule. */
export const COLLAPSED_ROLES: readonly SmartDiffRole[] = ["docs", "boilerplate"];

/** Colour of the role square in a group header. */
export const ROLE_COLORS: Record<SmartDiffRole, string> = {
  core: "var(--accent)",
  tests: "var(--ok, #3fb950)",
  wiring: "var(--warn)",
  docs: "var(--info)",
  boilerplate: "var(--text-muted)",
};

/** Role every file the server response misses falls back to. Mirrors
 * `FALLBACK_ROLE` in server `modules/smart-diff/constants.ts`; keep both in sync. */
export const FALLBACK_ROLE: SmartDiffRole = "core";
