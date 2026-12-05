/** Agent editor tabs that can be selected through ?tab=; anything else falls back to the first. */
export const VALID_TABS = ["config", "skills", "context"] as const;

export const DEFAULT_TAB = VALID_TABS[0];
