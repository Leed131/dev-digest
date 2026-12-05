import type { IconName } from "@devdigest/ui";

/** The five tour sections, in display order. `anchor` ids are stable. */
export const SECTIONS = [
  { key: "architecture", anchor: "architecture-overview", titleKey: "sections.architecture", icon: "Workflow" },
  { key: "critical_paths", anchor: "critical-paths", titleKey: "sections.criticalPaths", icon: "Activity" },
  { key: "run_locally", anchor: "how-to-run-locally", titleKey: "sections.runLocally", icon: "Command" },
  { key: "reading_path", anchor: "guided-reading-path", titleKey: "sections.readingPath", icon: "ListChecks" },
  { key: "first_tasks", anchor: "first-tasks", titleKey: "sections.firstTasks", icon: "Sparkles" },
] as const satisfies ReadonlyArray<{ key: string; anchor: string; titleKey: string; icon: IconName }>;

export type SectionKey = (typeof SECTIONS)[number]["key"];

/** Machine-readable skeleton reasons that have a message in the catalog. */
export const KNOWN_REASONS = [
  "index_degraded",
  "index_partial",
  "index_failed",
  "index_none",
  "no_stack_or_scripts",
  "no_clone",
  "llm_failed",
] as const;
