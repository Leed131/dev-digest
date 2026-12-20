/**
 * Pure, deterministic cross-agent finding grouping (no I/O, no LLM).
 *
 * Two findings (from completed columns) are linked when they are on the same
 * file, their line ranges overlap after widening each by LINE_WIDEN, and they
 * share a category OR their titles' token Jaccard similarity is ≥ JACCARD_MIN.
 * Groups are the transitive closure of that relation (union-find). The output
 * does not depend on column/finding input order.
 */
import type { AgentColumn, AgentColumnFinding, Conflict, ConflictTake } from '@devdigest/shared';
import { JACCARD_MIN, LINE_WIDEN, NOTE_MAX, SEVERITY_RANK } from './constants.js';

/** Lowercase alphanumeric tokens of a title (empties dropped). */
export function titleTokens(title: string): Set<string> {
  return new Set(title.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 0));
}

/** Jaccard similarity of two token sets (0 when both are empty). */
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Most severe first; ties → lowest start_line, then id. */
function moreSevere(a: AgentColumnFinding, b: AgentColumnFinding): number {
  return (
    SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
    a.start_line - b.start_line ||
    cmpStr(a.id, b.id)
  );
}

function linked(a: AgentColumnFinding, b: AgentColumnFinding, ta: Set<string>, tb: Set<string>): boolean {
  if (a.file !== b.file) return false;
  const overlap = a.start_line - LINE_WIDEN <= b.end_line + LINE_WIDEN && b.start_line - LINE_WIDEN <= a.end_line + LINE_WIDEN;
  if (!overlap) return false;
  return a.category === b.category || jaccard(ta, tb) >= JACCARD_MIN;
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

/** Group the findings of the done columns and compute each done column's take per group. */
export function groupFindings(columns: AgentColumn[]): Conflict[] {
  const done = columns.filter((c) => c.status === 'done');
  const findings = done
    .flatMap((c) => c.findings)
    .sort(
      (a, b) =>
        cmpStr(a.file, b.file) ||
        a.start_line - b.start_line ||
        a.end_line - b.end_line ||
        cmpStr(a.run_id, b.run_id) ||
        cmpStr(a.id, b.id),
    );
  const tokens = findings.map((f) => titleTokens(f.title));

  // Union-find over finding indices.
  const parent = findings.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  for (let i = 0; i < findings.length; i++) {
    for (let j = i + 1; j < findings.length; j++) {
      if (findings[j]!.file !== findings[i]!.file) break; // sorted by file
      if (linked(findings[i]!, findings[j]!, tokens[i]!, tokens[j]!)) {
        const ri = find(i);
        const rj = find(j);
        if (ri !== rj) parent[Math.max(ri, rj)] = Math.min(ri, rj);
      }
    }
  }

  const groups = new Map<number, AgentColumnFinding[]>();
  findings.forEach((f, i) => {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(f);
    else groups.set(r, [f]);
  });

  const out: Conflict[] = [];
  for (const members of groups.values()) {
    const start = Math.min(...members.map((f) => f.start_line));
    const end = Math.max(...members.map((f) => f.end_line));
    const head = [...members].sort(moreSevere)[0]!;
    const minId = members.map((f) => f.id).sort(cmpStr)[0]!;

    const takes: ConflictTake[] = done.map((col) => {
      const own = members.filter((f) => f.run_id === col.run_id).sort(moreSevere)[0];
      return own
        ? {
            agent_id: col.agent_id,
            run_id: col.run_id,
            persona: col.agent_name,
            verdict: own.severity,
            finding_id: own.id,
            note: truncate(own.rationale, NOTE_MAX),
          }
        : {
            agent_id: col.agent_id,
            run_id: col.run_id,
            persona: col.agent_name,
            verdict: 'ignored',
            finding_id: null,
            note: '',
          };
    });
    const flagged = new Set(takes.filter((t) => t.verdict !== 'ignored').map((t) => t.verdict));
    const isConflict = takes.some((t) => t.verdict === 'ignored') || flagged.size > 1;

    out.push({
      group_id: `${head.file}:${start}-${end}:${minId}`,
      file: head.file,
      line: start,
      start_line: start,
      end_line: end,
      title: head.title,
      is_conflict: isConflict,
      takes,
    });
  }

  return out.sort((a, b) => cmpStr(a.file, b.file) || a.start_line - b.start_line || cmpStr(a.title, b.title));
}

/** Header totals: column count, max known duration (0 if none), sum of known costs (null if none). */
export function computeTotals(columns: AgentColumn[]): {
  agent_count: number;
  total_duration_ms: number;
  total_cost_usd: number | null;
} {
  const durations = columns.map((c) => c.duration_ms).filter((d): d is number => d !== null);
  const costs = columns.map((c) => c.cost_usd).filter((c): c is number => c !== null);
  return {
    agent_count: columns.length,
    total_duration_ms: durations.length > 0 ? Math.max(...durations) : 0,
    total_cost_usd: costs.length > 0 ? costs.reduce((s, c) => s + c, 0) : null,
  };
}
