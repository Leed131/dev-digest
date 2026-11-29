/**
 * Prompt section metadata — what a prompt is made of, WITHOUT its content.
 *
 * Pure (no I/O, no logger, no env): reviewer-core only describes the sections;
 * the caller decides whether and where to log them. A `preview` exists only
 * when the caller asked for one (`previewChars > 0`) AND the source is trusted
 * text we author or curate (system / agent / skill) — never PR text, linked
 * sources, specs, repo code, the diff or the derived intent.
 */

export type PromptSource =
  | 'system'
  | 'agent'
  | 'skill'
  | 'memory'
  | 'spec'
  | 'repo-map'
  | 'callers'
  | 'pr-meta'
  | 'pr-description'
  | 'intent'
  | 'diff'
  | 'task'
  | 'linked-source'
  | 'file-outline';

export type PromptTrust = 'trusted' | 'untrusted';

export interface PromptSection {
  /** Stable section name, e.g. `system`, `skills`, `diff`, `source-0`. */
  name: string;
  source: PromptSource;
  trust: PromptTrust;
  chars: number;
  /** Estimated tokens (chars / 4). */
  tokens: number;
  /** Capped head of the text; set only for system / agent / skill sources, never redacted here. */
  preview?: string;
}

/** Sources whose text is ours (not author-, repo- or user-derived) and may be previewed. */
const PREVIEWABLE: ReadonlySet<PromptSource> = new Set<PromptSource>(['system', 'agent', 'skill']);

/** Rough token estimate (chars / 4) — reviewer-core has no tokenizer. */
function approxTokens(chars: number): number {
  return Math.ceil(chars / 4);
}

export function sectionMeta(
  name: string,
  source: PromptSource,
  trust: PromptTrust,
  text: string,
  previewChars = 0,
): PromptSection {
  const section: PromptSection = { name, source, trust, chars: text.length, tokens: approxTokens(text.length) };
  if (previewChars > 0 && PREVIEWABLE.has(source)) {
    section.preview = text.slice(0, previewChars);
  }
  return section;
}
