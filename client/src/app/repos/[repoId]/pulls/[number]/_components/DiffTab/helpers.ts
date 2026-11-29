import type { FindingRecord, PrFile, ReviewRecord, SmartDiff, SmartDiffRole } from "@devdigest/shared";
import { FALLBACK_ROLE } from "./constants";

/**
 * "Latest" findings: per agent the newest review of the PR (a review without an
 * agent is its own bucket). Mirrors `latestReviewsPerAgent` in the server's
 * `modules/smart-diff/helpers.ts` (drives `finding_lines`); keep both in sync.
 */
export function latestFindings(reviews: ReviewRecord[]): FindingRecord[] {
  const best = new Map<string, ReviewRecord>();
  for (const r of reviews) {
    const key = r.agent_id ?? `review:${r.id}`;
    const cur = best.get(key);
    if (!cur || Date.parse(r.created_at) > Date.parse(cur.created_at)) best.set(key, r);
  }
  return [...best.values()].flatMap((r) => r.findings);
}

export interface RoleGroup {
  role: SmartDiffRole;
  files: PrFile[];
}

/**
 * Smart order: groups in the server's order; inside a group files keep their
 * GitHub (`pr.files`) order; files the response lacks fall back to core.
 */
export function buildRoleGroups(files: PrFile[], smart: SmartDiff): RoleGroup[] {
  const index = new Map(files.map((f, i) => [f.path, i]));
  const known = new Set<string>();
  const groups: RoleGroup[] = [];
  for (const g of smart.groups) {
    const members = g.files
      .filter((f) => index.has(f.path))
      .map((f) => {
        known.add(f.path);
        return files[index.get(f.path)!]!;
      })
      .sort((a, b) => index.get(a.path)! - index.get(b.path)!);
    if (members.length > 0) groups.push({ role: g.role, files: members });
  }
  const missing = files.filter((f) => !known.has(f.path));
  if (missing.length > 0) {
    const core = groups.find((g) => g.role === FALLBACK_ROLE);
    if (core) core.files = [...core.files, ...missing].sort((a, b) => index.get(a.path)! - index.get(b.path)!);
    else groups.unshift({ role: FALLBACK_ROLE, files: missing });
  }
  return groups;
}

/** Number of files in `files` that have at least one active finding. */
export function filesWithFindings(files: PrFile[], activePaths: Set<string>): number {
  return files.filter((f) => activePaths.has(f.path)).length;
}
