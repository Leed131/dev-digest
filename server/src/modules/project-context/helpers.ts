import type { ContextDocType } from '@devdigest/shared';
import {
  DOC_TYPES,
  MAX_DOC_TOKENS,
  MAX_TOTAL_TOKENS,
  MIN_TRUNCATED_TOKENS,
  TRUNCATION_MARKER,
} from './constants.js';

/**
 * Glob → RegExp over `/`-separated repo paths. Supports `**` (any depth; `**\/`
 * also matches zero directories), `*`, `?` and `{a,b}` alternation. Everything
 * else is matched literally.
 */
export function globToRegExp(glob: string): RegExp {
  let out = '';
  let braceDepth = 0;
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          out += '(?:.*/)?';
          i += 2;
        } else {
          out += '.*';
          i += 1;
        }
      } else out += '[^/]*';
    } else if (c === '?') out += '[^/]';
    else if (c === '{') {
      braceDepth++;
      out += '(?:';
    } else if (c === '}' && braceDepth > 0) {
      braceDepth--;
      out += ')';
    } else if (c === ',' && braceDepth > 0) out += '|';
    else out += c.replace(/[.+^$()|[\]\\{}]/g, '\\$&');
  }
  while (braceDepth-- > 0) out += ')';
  return new RegExp(`^${out}$`);
}

/** True when `path` matches at least one of the globs. */
export function matchesAnyGlob(path: string, globs: string[]): boolean {
  return globs.some((g) => globToRegExp(g).test(path));
}

/** The first directory segment (from the root) named specs / docs / insights, else 'other'. */
export function classifyDoc(path: string): ContextDocType {
  const dirs = path.split('/').slice(0, -1);
  for (const d of dirs) {
    const lower = d.toLowerCase();
    if ((DOC_TYPES as readonly string[]).includes(lower)) return lower as ContextDocType;
  }
  return 'other';
}

export function docName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

export function docFolder(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
}

/** Cheap token estimate used by the listing (one `ls-tree -l` call, no reads). */
export function estimateTokens(bytes: number): number {
  return Math.ceil(bytes / 4);
}

/** A repo-relative `.md` path that cannot leave the tree: plain characters only. */
export function isSafeDocPath(path: string): boolean {
  if (!path || path.length > 300 || path.startsWith('/') || path.startsWith('-')) return false;
  if (!/\.md$/i.test(path)) return false;
  if (!/^[A-Za-z0-9._/-]+$/.test(path)) return false;
  return path.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..');
}

export interface PathSource {
  /** Skill name + id for skill-sourced paths; absent for the agent's own list. */
  skill?: { id: string; name: string };
  paths: string[];
}

export interface OrderedDoc {
  path: string;
  source: 'agent' | 'skill';
  skill: string | null;
}

/**
 * Agent documents first (their own order), then each skill's in the order given;
 * a path attached more than once appears only at its first position.
 */
export function orderAndDedupe(agentPaths: string[], skills: PathSource[]): OrderedDoc[] {
  const seen = new Set<string>();
  const out: OrderedDoc[] = [];
  const add = (path: string, source: 'agent' | 'skill', skill: string | null) => {
    if (seen.has(path)) return;
    seen.add(path);
    out.push({ path, source, skill });
  };
  for (const p of agentPaths) add(p, 'agent', null);
  for (const s of skills) for (const p of s.paths) add(p, 'skill', s.skill?.name ?? null);
  return out;
}

export type DocStatus = 'read' | 'truncated' | 'unavailable' | 'omitted';

export interface RawDoc extends OrderedDoc {
  /** null = the file could not be read (missing path/branch, too large, empty). */
  content: string | null;
}

export interface CappedDoc extends OrderedDoc {
  status: DocStatus;
  tokens: number;
  /** Final text to put in the prompt; empty for unavailable / omitted documents. */
  content: string;
}

/** Longest prefix of `text` that, with the marker appended, fits `limit` tokens. */
export function truncateToTokens(text: string, limit: number, count: (s: string) => number): string {
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (count(text.slice(0, mid) + TRUNCATION_MARKER) <= limit) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo) + TRUNCATION_MARKER;
}

/**
 * Apply the per-document and per-run token caps in order. A document crossing
 * the run total is truncated to what is left; later documents become `omitted`.
 */
export function applyCaps(
  docs: RawDoc[],
  count: (s: string) => number,
  caps: { perDoc?: number; total?: number } = {},
): CappedDoc[] {
  const perDoc = caps.perDoc ?? MAX_DOC_TOKENS;
  const total = caps.total ?? MAX_TOTAL_TOKENS;
  let used = 0;
  return docs.map((d): CappedDoc => {
    const base = { path: d.path, source: d.source, skill: d.skill };
    if (d.content === null) return { ...base, status: 'unavailable', tokens: 0, content: '' };
    const remaining = total - used;
    if (remaining < MIN_TRUNCATED_TOKENS) return { ...base, status: 'omitted', tokens: 0, content: '' };
    const limit = Math.min(perDoc, remaining);
    const tokens = count(d.content);
    if (tokens <= limit) {
      used += tokens;
      return { ...base, status: 'read', tokens, content: d.content };
    }
    const content = truncateToTokens(d.content, limit, count);
    const t = count(content);
    used += t;
    return { ...base, status: 'truncated', tokens: t, content };
  });
}
