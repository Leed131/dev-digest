import type { ConventionCandidate, ConventionStatus } from '@devdigest/shared';
import type { ConventionRow } from '../../db/rows.js';
import { MAX_FILE_LINES, MAX_SNIPPET_LINES } from './constants.js';

/** One file sent to the model. */
export interface SampleFile {
  path: string;
  content: string;
}

/** What the model returns for one convention (before the evidence check). */
export interface RawCandidate {
  rule: string;
  category: string;
  evidence_path: string;
  evidence_snippet: string;
  confidence: number;
}

/** A candidate whose evidence was found in the file by code. */
export interface GroundedCandidate {
  rule: string;
  category: string;
  evidencePath: string;
  evidenceLine: number;
  evidenceSnippet: string;
  confidence: number;
}

/** First `MAX_FILE_LINES` lines of a file (keeps the prompt bounded). */
export function truncateLines(content: string, max = MAX_FILE_LINES): string {
  const lines = content.split('\n');
  return lines.length <= max ? content : `${lines.slice(0, max).join('\n')}\n[… truncated]`;
}

/** Escape a closing tag so file content cannot break out of its untrusted block. */
function escapeUntrusted(text: string): string {
  return text.replace(/<\/\s*untrusted\s*>/gi, '<\\/untrusted>');
}

/** The user message: every sample file inside its own `<untrusted>` block. */
export function buildUserPrompt(repoFullName: string, files: SampleFile[]): string {
  const blocks = files.map(
    (f) => `<untrusted path="${f.path}">\n${escapeUntrusted(truncateLines(f.content))}\n</untrusted>`,
  );
  return `Repository: ${repoFullName}\n\nSample files (${files.length}):\n\n${blocks.join('\n\n')}`;
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Find `snippet` in `content`, ignoring indentation and runs of whitespace,
 * matching whole consecutive lines. Returns the 1-based start line and the
 * snippet exactly as it is in the file, or null when it is not there.
 */
export function findSnippet(content: string, snippet: string): { line: number; text: string } | null {
  const want = snippet
    .split('\n')
    .map(squash)
    .filter((l) => l.length > 0)
    .slice(0, MAX_SNIPPET_LINES);
  if (want.length === 0) return null;
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    if (!squash(lines[i]!).includes(want[0]!)) continue;
    let j = i;
    let k = 0;
    let ok = true;
    while (k < want.length) {
      if (j >= lines.length) {
        ok = false;
        break;
      }
      const have = squash(lines[j]!);
      if (have.length === 0) {
        j += 1; // blank lines in the file do not count
        continue;
      }
      // first/last line may be partial (the model trims them); middle lines must match
      const match = k === 0 || k === want.length - 1 ? have.includes(want[k]!) : have === want[k];
      if (!match) {
        ok = false;
        break;
      }
      j += 1;
      k += 1;
    }
    if (ok) return { line: i + 1, text: lines.slice(i, j).join('\n') };
  }
  return null;
}

/**
 * Evidence check by code: keep a candidate only when its path is one of the
 * files the model was given and its snippet occurs in that file. No model call.
 */
export function groundCandidates(raw: RawCandidate[], files: SampleFile[]): GroundedCandidate[] {
  const byPath = new Map(files.map((f) => [f.path, f.content]));
  const out: GroundedCandidate[] = [];
  for (const c of raw) {
    const rule = c.rule.trim();
    const content = byPath.get(c.evidence_path.trim());
    if (!rule || content === undefined) continue;
    const found = findSnippet(content, c.evidence_snippet);
    if (!found) continue;
    out.push({
      rule,
      category: c.category.trim().toLowerCase() || 'general',
      evidencePath: c.evidence_path.trim(),
      evidenceLine: found.line,
      evidenceSnippet: found.text,
      confidence: Math.min(1, Math.max(0, c.confidence)),
    });
  }
  return out;
}

/** Key used to detect the same rule across scans (case/space-insensitive). */
export function ruleKey(rule: string): string {
  return squash(rule).toLowerCase().replace(/[.;]+$/, '');
}

/** Drop candidates that repeat an accepted rule or each other. */
export function dedupeAgainst(candidates: GroundedCandidate[], keptRules: string[]): GroundedCandidate[] {
  const seen = new Set(keptRules.map(ruleKey));
  return candidates.filter((c) => {
    const k = ruleKey(c.rule);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function toConventionDto(row: ConventionRow): ConventionCandidate {
  return {
    id: row.id,
    rule: row.rule,
    category: row.category,
    evidence_path: row.evidencePath ?? '',
    evidence_line: row.evidenceLine ?? null,
    evidence_snippet: row.evidenceSnippet ?? '',
    confidence: row.confidence ?? 0,
    status: row.status as ConventionStatus,
    accepted: row.status === 'accepted',
    created_at: row.createdAt.toISOString(),
  };
}
