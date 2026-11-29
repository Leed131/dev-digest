import type { PromptSection } from '@devdigest/reviewer-core';
import type { AppConfig } from './config.js';
import { redactSecrets } from './redact.js';

/**
 * `prompt.assembled` — one structured ops event per prompt build.
 *
 * Contains ONLY section names, source kinds, sizes, token estimates, model,
 * provider and correlation ids. Never PR text, linked sources (or their refs),
 * spec content, the diff or keys. In verbose mode a redacted, capped preview of
 * system / skill sections is added (reviewer-core only produces previews for
 * those sources). The sink is pino-only: it must never reach the SSE RunBus.
 */

/** Preview length requested from reviewer-core and enforced again here. */
export const PROMPT_PREVIEW_CHARS = 200;

export type OpsSink = (msg: string, data: Record<string, unknown>) => void;

export interface PromptAssembledEvent {
  call: 'review' | 'intent';
  correlationId: string;
  model: string;
  provider: string;
  sections: PromptSection[];
  totalTokens: number;
  /** 0-based chunk number (map-reduce only); file paths are deliberately not logged. */
  chunkIndex?: number;
  prId?: string;
  runIds?: string[];
}

/** Preview length to ask reviewer-core for (0 unless verbose is in effect). */
export function previewCharsFor(cfg: AppConfig['promptLog']): number {
  return cfg.mode === 'verbose' ? PROMPT_PREVIEW_CHARS : 0;
}

export function logPromptAssembled(sink: OpsSink | undefined, cfg: AppConfig['promptLog'], e: PromptAssembledEvent): void {
  if (!sink || cfg.mode === 'off') return;
  const verbose = cfg.mode === 'verbose';
  const sections = e.sections.map((s) => ({
    name: s.name,
    source: s.source,
    trust: s.trust,
    chars: s.chars,
    tokens: s.tokens,
    ...(verbose && s.preview ? { preview: redactSecrets(s.preview).slice(0, PROMPT_PREVIEW_CHARS) } : {}),
  }));
  sink('prompt.assembled', {
    event: 'prompt.assembled',
    call: e.call,
    correlation_id: e.correlationId,
    ...(e.prId ? { pr_id: e.prId } : {}),
    ...(e.runIds ? { run_ids: e.runIds } : {}),
    ...(e.chunkIndex !== undefined ? { chunk_index: e.chunkIndex } : {}),
    model: e.model,
    provider: e.provider,
    sections,
    total_tokens: e.totalTokens,
  });
}
