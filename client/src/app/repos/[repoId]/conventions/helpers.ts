/* Pure helpers for the Conventions page: the merged skill draft and labels. */
import type { ConventionCandidate } from "@devdigest/shared";

export const DEFAULT_SKILL_NAME = "repo-conventions";

/** Last line of the evidence snippet (start line + snippet height - 1). */
export function evidenceEndLine(c: Pick<ConventionCandidate, "evidence_line" | "evidence_snippet">): number | undefined {
  if (c.evidence_line == null) return undefined;
  return c.evidence_line + Math.max(0, c.evidence_snippet.split("\n").length - 1);
}

/** `path:12` or `path:12-15` (just `path` when the line is unknown). */
export function evidenceLabel(c: ConventionCandidate): string {
  if (c.evidence_line == null) return c.evidence_path;
  const end = evidenceEndLine(c)!;
  return end === c.evidence_line ? `${c.evidence_path}:${c.evidence_line}` : `${c.evidence_path}:${c.evidence_line}-${end}`;
}

export interface ConventionsSkillDraft {
  name: string;
  description: string;
  body: string;
  evidence_files: string[];
}

/**
 * Merge ACCEPTED conventions into one skill draft: one `##` section per
 * category (in first-seen order), each rule followed by its evidence.
 * Pending and rejected conventions never reach the body.
 */
export function buildConventionsSkill(all: ConventionCandidate[], repoFullName: string): ConventionsSkillDraft {
  const accepted = all.filter((c) => c.status === "accepted");
  const byCategory = new Map<string, ConventionCandidate[]>();
  for (const c of accepted) {
    const list = byCategory.get(c.category) ?? [];
    list.push(c);
    byCategory.set(c.category, list);
  }
  const sections = [...byCategory.entries()].map(
    ([category, items]) =>
      `## ${category}\n` + items.map((c) => `${c.rule.trim()}\nDetected in \`${evidenceLabel(c)}\`.`).join("\n\n"),
  );
  const body = [
    `# ${DEFAULT_SKILL_NAME}`,
    "House conventions detected in this repo. Flag changes that violate any rule below and cite the offending `file:line`.",
    ...sections,
  ].join("\n\n");
  const n = accepted.length;
  return {
    name: DEFAULT_SKILL_NAME,
    description: `${n} house ${n === 1 ? "convention" : "conventions"} extracted from ${repoFullName}`,
    body,
    evidence_files: [...new Set(accepted.map((c) => c.evidence_path))],
  };
}

/** "19m ago" style label for the last scan. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const sec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (sec < 60) return "just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
