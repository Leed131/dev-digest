import type { FindingRecord, ReviewRecord, SmartDiff, SmartDiffRole } from "@devdigest/shared";

export type RiskLevel = "high" | "medium" | "low";

/**
 * Risk of the PR from the latest review's ACTIVE findings (dismissed ones do
 * not count): any CRITICAL → high, any WARNING → medium, otherwise low.
 * null = no review yet, so no risk is claimed.
 */
export function riskFromFindings(reviewed: boolean, findings: FindingRecord[]): RiskLevel | null {
  if (!reviewed) return null;
  const active = findings.filter((f) => !f.dismissed_at);
  if (active.some((f) => f.severity === "CRITICAL")) return "high";
  if (active.some((f) => f.severity === "WARNING")) return "medium";
  return "low";
}

/** The newest review that has a non-empty summary, if any. */
export function latestSummary(reviews: ReviewRecord[]): string | null {
  const sorted = [...reviews].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return sorted.find((r) => r.summary && r.summary.trim())?.summary?.trim() ?? null;
}

/** File count per role in Smart Diff order, skipping empty roles. */
export function roleCounts(smart: SmartDiff | undefined): { role: SmartDiffRole; count: number }[] {
  if (!smart) return [];
  return smart.groups.filter((g) => g.files.length > 0).map((g) => ({ role: g.role, count: g.files.length }));
}

/**
 * First sentence of a text, so the brief headline stays short even when the
 * intent summary is a paragraph. A sentence ends at ".", "!" or "?" followed by
 * a space and a capital letter, so "e.g. 45s" does not split.
 */
export function firstSentence(text: string): string {
  const trimmed = text.trim();
  const m = /^(.+?[.!?])\s+(?=[A-Z])/s.exec(trimmed);
  return (m?.[1] ?? trimmed).trim();
}
