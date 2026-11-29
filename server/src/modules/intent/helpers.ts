import type { IntentSource, PrIntentRecord, ReviewIntent, TraceIntent } from '@devdigest/shared';
import type { IntentRow } from './repository.js';
import { MAX_LINKS, MAX_REF_CHARS, SPEC_EXTENSIONS, URL_ALLOWLIST } from './constants.js';

/**
 * Pure helpers of the intent module (no DB, network or `this`). The PR body is
 * untrusted: everything extracted from it is validated here before a service
 * reads GitHub, git or the network.
 */

export type Link =
  | { kind: 'issue'; ref: string; number: number }
  | { kind: 'spec'; ref: string; path: string }
  | { kind: 'url'; ref: string; url: string; allowed: boolean };

const EXT = SPEC_EXTENSIONS.join('|');
const URL_RE = /https?:\/\/[^\s<>()[\]"'`]+/gi;
const CLOSING_ISSUE_RE = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d{1,7})\b/gi;
const BARE_ISSUE_RE = /(?<![\w/&#])#(\d{1,7})\b/g;
const SPEC_PATH_RE = new RegExp(
  `(?<![\\w./:@-])((?:[\\w.-]+/)*[\\w.-]+\\.(?:${EXT}))(?![\\w/-])`,
  'gi',
);

/** A repo-relative path that cannot leave the checkout. */
export function isSafeSpecPath(path: string): boolean {
  if (!path || path.length > 200 || path.startsWith('/') || path.startsWith('-')) return false;
  if (!new RegExp(`\\.(?:${EXT})$`, 'i').test(path)) return false;
  // Only plain path characters: no whitespace, control chars, quotes, <, >, backslash.
  if (!/^[A-Za-z0-9._/-]+$/.test(path)) return false;
  return path.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..');
}

/** Same rule as reviewer-core `safeRef`: refs in logs keep plain characters only. */
export function safeRef(ref: string): string {
  return ref.replace(/[^A-Za-z0-9._/#:-]/g, '_').slice(0, 120);
}

/** `origin + pathname` only: query strings and fragments can carry tokens. */
export function stripUrl(raw: string): { url: URL; ref: string } | null {
  let url: URL;
  try {
    url = new URL(raw.replace(/[.,;:!?]+$/, ''));
  } catch {
    return null;
  }
  url.search = '';
  url.hash = '';
  url.username = '';
  url.password = '';
  return { url, ref: `${url.origin}${url.pathname}`.slice(0, MAX_REF_CHARS) };
}

export function isAllowedHost(url: URL): boolean {
  return url.protocol === 'https:' && URL_ALLOWLIST.includes(url.hostname.toLowerCase());
}

/**
 * Links worth reading, in priority order (issues, repo specs, other URLs),
 * deduplicated and capped at MAX_LINKS.
 */
export function extractLinks(body: string, repo: { owner: string; name: string }): Link[] {
  const text = body ?? '';
  const issues: Link[] = [];
  const specs: Link[] = [];
  const urls: Link[] = [];
  const seen = new Set<string>();
  const add = (list: Link[], link: Link) => {
    if (seen.has(link.ref)) return;
    seen.add(link.ref);
    list.push(link);
  };
  const repoPrefix = `/${repo.owner}/${repo.name}/`.toLowerCase();

  for (const m of text.matchAll(CLOSING_ISSUE_RE)) {
    add(issues, { kind: 'issue', ref: `#${m[1]}`, number: Number(m[1]) });
  }
  for (const m of text.matchAll(URL_RE)) {
    const parsed = stripUrl(m[0]);
    if (!parsed) continue;
    const { url } = parsed;
    const host = url.hostname.toLowerCase();
    const path = url.pathname.toLowerCase();
    if (host === 'github.com' && path.startsWith(repoPrefix)) {
      const issue = /^\/[^/]+\/[^/]+\/issues\/(\d{1,7})$/.exec(url.pathname);
      if (issue) {
        add(issues, { kind: 'issue', ref: `#${issue[1]}`, number: Number(issue[1]) });
        continue;
      }
      const blob = /^\/[^/]+\/[^/]+\/blob\/[^/]+\/(.+)$/.exec(url.pathname);
      if (blob) {
        const specPath = decodeURIComponent(blob[1]!);
        if (isSafeSpecPath(specPath)) {
          add(specs, { kind: 'spec', ref: specPath.slice(0, MAX_REF_CHARS), path: specPath });
          continue;
        }
      }
    }
    add(urls, { kind: 'url', ref: parsed.ref, url: parsed.url.toString(), allowed: isAllowedHost(url) });
  }
  // Bare `#N` and spec paths are looked up in the text with URLs removed.
  const plain = text.replace(URL_RE, ' ');
  for (const m of plain.matchAll(BARE_ISSUE_RE)) {
    add(issues, { kind: 'issue', ref: `#${m[1]}`, number: Number(m[1]) });
  }
  for (const m of plain.matchAll(SPEC_PATH_RE)) {
    if (isSafeSpecPath(m[1]!)) add(specs, { kind: 'spec', ref: m[1]!, path: m[1]! });
  }
  return [...issues, ...specs, ...urls].slice(0, MAX_LINKS);
}

/** Cut `text` to `max` chars; `truncated` tells the caller to mark the source. */
export function capText(text: string, max: number): { text: string; truncated: boolean } {
  return text.length > max ? { text: text.slice(0, max), truncated: true } : { text, truncated: false };
}

export function shortSha(sha: string | null | undefined): string {
  return (sha ?? '').slice(0, 7) || 'unknown';
}

/** One-line source summary for the run log: refs and statuses only. */
export function describeSources(sources: Pick<IntentSource, 'kind' | 'ref' | 'status'>[]): string {
  const list = sources.filter((s) => s.kind !== 'pr');
  return list.length ? list.map((s) => `${s.kind} ${safeRef(s.ref)} ${s.status}`).join(', ') : 'none';
}

export function toIntentDto(row: IntentRow, currentHeadSha: string): PrIntentRecord {
  return {
    pr_id: row.prId,
    head_sha: row.headSha,
    summary: row.intent,
    in_scope: row.inScope,
    out_of_scope: row.outOfScope,
    confidence: row.confidence,
    sources: row.sources as IntentSource[],
    missing_context: row.missingContext,
    model: row.model,
    provider: row.provider,
    cost_usd: row.costUsd,
    is_stale: row.headSha !== currentHeadSha,
    created_at: row.updatedAt.toISOString(),
  };
}

/** The intent the reviewer prompt receives. */
export function toReviewIntent(row: IntentRow): ReviewIntent {
  return {
    summary: row.intent,
    in_scope: row.inScope,
    out_of_scope: row.outOfScope,
    confidence: row.confidence,
    missing_context: row.missingContext,
    sources: row.sources as IntentSource[],
  };
}

/** Trace section for a reused (no model call) intent. */
export function reusedTrace(row: IntentRow): TraceIntent {
  return {
    provider: row.provider,
    model: row.model,
    reused: true,
    head_sha: row.headSha,
    confidence: row.confidence,
    sources: row.sources as IntentSource[],
    missing_context: row.missingContext,
    tokens_in: null,
    tokens_out: null,
    cost_usd: null,
    duration_ms: 0,
    prompt_tokens: null,
  };
}
