import {
  BRIEF_MAX_FOCUS,
  BRIEF_MAX_RISKS,
  PrBriefStored,
  type BlastRadius,
  type BriefFileRef,
  type BriefMissing,
  type Intent,
  type PrBriefRecord,
  type Risk,
  type ReviewFocusItem,
} from '@devdigest/shared';
import { wrapUntrusted } from '../../platform/prompt.js';
import {
  BODY_CHAR_LEVELS,
  BRIEF_INPUT_TARGET_TOKENS,
  BRIEF_MAX_TITLE_CHARS,
  CALLERS_PER_SYMBOL_LEVELS,
  FILE_STAT_LEVELS,
  INTENT_LEVELS,
  SPEC_DOC_LEVELS,
  SYMBOL_CAP_LEVELS,
} from './constants.js';
import type { BriefLlmOutput } from './llm-schema.js';

// ---------------------------------------------------------------- paths

/**
 * Comparison key for a model-written path: backslashes → `/`, leading `./`,
 * `/`, and git's `a/` / `b/` diff prefixes stripped, lower-cased (AC-7).
 */
export function normalizePath(p: string): string {
  return stripVcsPrefix(lightNormalize(p));
}

function lightNormalize(p: string): string {
  let s = p.trim().replace(/\\/g, '/');
  for (;;) {
    const next = s.replace(/^\.\//, '').replace(/^\/+/, '');
    if (next === s) break;
    s = next;
  }
  return s.toLowerCase();
}

function stripVcsPrefix(s: string): string {
  return s.replace(/^[ab]\//, '');
}

/** Maps normalised keys to canonical paths; the first registered canonical path wins. */
export class PathIndex {
  private byKey = new Map<string, string>();

  constructor(canonical: string[]) {
    for (const c of canonical) {
      for (const key of [lightNormalize(c), normalizePath(c)]) {
        if (!this.byKey.has(key)) this.byKey.set(key, c);
      }
    }
  }

  /** Canonical path for `p`, or null when it is not in the set. An exact (light) match beats a prefix-stripped one. */
  resolve(p: string): string | null {
    const light = lightNormalize(p);
    return this.byKey.get(light) ?? this.byKey.get(stripVcsPrefix(light)) ?? null;
  }
}

// ---------------------------------------------------------------- grounding

export interface GroundedBrief {
  risks: Risk[];
  review_focus: ReviewFocusItem[];
  /** Refs and focus items removed because their file is not in the allowed set. */
  droppedRefs: number;
}

/** AC-7: allowed = PR files ∪ blast changed-symbol files ∪ ALL caller files (never the trimmed prompt list). */
export function allowedPaths(prFiles: string[], blast: BlastRadius | null): string[] {
  const out = [...prFiles];
  if (blast) {
    for (const s of blast.changed_symbols) out.push(s.file);
    for (const d of blast.downstream) for (const c of d.callers) out.push(c.file);
  }
  return out;
}

const posInt = (n: number | null | undefined): number | undefined =>
  typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : undefined;

/**
 * Keep only what points at a real file (rewritten to the canonical path so
 * `?file=` equals `PrFile.path`), drop risks left without a ref, apply the
 * caps (AC-8, AC-30) and count what was dropped.
 */
export function groundBrief(out: BriefLlmOutput, allowed: string[], prFiles: string[]): GroundedBrief {
  // PR paths first so a path present in both sets resolves to the PR spelling.
  const index = new PathIndex([...prFiles, ...allowed]);
  let dropped = 0;

  const risks: Risk[] = [];
  for (const r of out.risks) {
    const refs: BriefFileRef[] = [];
    for (const ref of r.file_refs) {
      const file = index.resolve(ref.file);
      if (!file) {
        dropped++;
        continue;
      }
      const start = posInt(ref.start_line);
      const end = posInt(ref.end_line);
      refs.push({
        file,
        ...(start !== undefined ? { start_line: start } : {}),
        ...(end !== undefined && (start === undefined || end >= start) ? { end_line: end } : {}),
      });
    }
    if (refs.length === 0 || r.title.trim() === '') continue;
    risks.push({ kind: r.kind, title: r.title, explanation: r.explanation, severity: r.severity, file_refs: refs });
  }

  const focus: ReviewFocusItem[] = [];
  for (const f of out.review_focus) {
    const file = index.resolve(f.file);
    const line = posInt(f.line);
    if (!file || line === undefined || f.reason.trim() === '') {
      dropped++;
      continue;
    }
    focus.push({ file, line, reason: f.reason });
  }

  return {
    risks: risks.slice(0, BRIEF_MAX_RISKS),
    review_focus: focus.slice(0, BRIEF_MAX_FOCUS),
    droppedRefs: dropped,
  };
}

// ---------------------------------------------------------------- missing facts

export interface MissingFacts {
  intent: boolean;
  /** Reason reported when `intent` is false (default `not_detected`). */
  intentReason?: string;
  /** null = blast data usable; otherwise a short machine-readable reason. */
  blastReason: string | null;
  /** Documents attached to the reviewing agents vs documents actually read. */
  specs: { attachedPaths: number; docs: number };
}

/** AC-27/28: name every fact the brief was generated without, with a reason. */
export function buildMissing(f: MissingFacts): BriefMissing[] {
  const out: BriefMissing[] = [];
  if (!f.intent) out.push({ item: 'intent', reason: f.intentReason ?? 'not_detected' });
  if (f.blastReason) out.push({ item: 'blast', reason: f.blastReason });
  if (f.specs.docs === 0) {
    out.push({ item: 'specs', reason: f.specs.attachedPaths === 0 ? 'none_attached' : 'unavailable' });
  }
  return out;
}

// ---------------------------------------------------------------- stored → record

/** A stored json that fails the schema counts as "no brief". */
export function parseStored(json: unknown): PrBriefStored | null {
  const parsed = PrBriefStored.safeParse(json);
  return parsed.success ? parsed.data : null;
}

/** AC-23: stale when the PR head moved since generation. */
export function toRecord(stored: PrBriefStored, prId: string, currentHeadSha: string): PrBriefRecord {
  return { ...stored, pr_id: prId, stale: stored.head_sha !== currentHeadSha };
}

// ---------------------------------------------------------------- input assembly

export interface BriefFileStat {
  path: string;
  role: string;
  additions: number;
  deletions: number;
}

export interface BriefInputFacts {
  title: string;
  body: string | null;
  repoFullName: string;
  baseBranch: string;
  files: BriefFileStat[];
  intent: Intent | null;
  blast: BlastRadius | null;
  specs: { path: string; content: string }[];
}

export interface AssembledBriefInput {
  system: string;
  user: string;
  /** Token count of system + user (the whole request). */
  inputTokens: number;
  /** Stages that had to cut something, in ladder order. */
  trimmed: string[];
}

interface Levels {
  specs: number;
  callers: number;
  body: number;
  intent: number;
  files: number;
  symbols: number;
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** Render the user message. Never contains patch or hunk text, only paths, roles and +/- counts. */
export function renderBriefUser(f: BriefInputFacts, lv: Levels): string {
  const parts: string[] = [];
  const title = cut(oneLine(f.title), BRIEF_MAX_TITLE_CHARS);
  const body = lv.body > 0 ? cut((f.body ?? '').trim(), lv.body) : '';
  parts.push(wrapUntrusted('pr-description', [`Repository: ${f.repoFullName}`, `Base: ${f.baseBranch}`, `Title: ${title}`, body ? `\n${body}` : ''].filter(Boolean).join('\n')));

  if (f.intent && lv.intent < 2) {
    const lines = [`Intent: ${f.intent.intent}`];
    if (lv.intent === 0) {
      if (f.intent.in_scope.length) lines.push('In scope:', ...f.intent.in_scope.map((x) => `- ${x}`));
      if (f.intent.out_of_scope.length) lines.push('Out of scope:', ...f.intent.out_of_scope.map((x) => `- ${x}`));
    }
    parts.push(wrapUntrusted('intent', lines.join('\n')));
  }

  const shown = f.files.slice(0, lv.files);
  const fileLines = shown.map((x) => `- ${x.path} [${x.role}] +${x.additions}/-${x.deletions}`);
  if (f.files.length > shown.length) fileLines.push(`(+${f.files.length - shown.length} more changed files not listed)`);
  parts.push(wrapUntrusted('changed-files', fileLines.join('\n')));

  if (f.blast) {
    const lines: string[] = [];
    if (f.blast.summary) lines.push(`Summary: ${f.blast.summary}`);
    const syms = f.blast.changed_symbols.slice(0, lv.symbols);
    if (syms.length) lines.push('Changed symbols:', ...syms.map((s) => `- ${s.name} (${s.kind}) ${s.file}`));
    if (lv.callers > 0) {
      const callerLines: string[] = [];
      for (const d of f.blast.downstream) {
        const cs = d.callers.slice(0, lv.callers);
        if (cs.length) callerLines.push(`${d.symbol} is called by:`, ...cs.map((c) => `- ${c.name} ${c.file}:${c.line}`));
      }
      if (callerLines.length) parts.push(wrapUntrusted('callers', callerLines.join('\n')));
    }
    if (lines.length) parts.push(wrapUntrusted('blast', lines.join('\n')));
  }

  for (const d of f.specs.slice(0, lv.specs)) parts.push(wrapUntrusted(`specs:${d.path}`, d.content));

  parts.push('Write the PR brief for the facts above.');
  return parts.join('\n\n');
}

/**
 * AC-16/17/18: build the request and trim until system + user fit the target.
 * Order: specs → callers → description/intent → file stats → changed symbols.
 * `count` is the container tokenizer.
 */
export function assembleBriefInput(
  f: BriefInputFacts,
  system: string,
  count: (s: string) => number,
  targetTokens: number = BRIEF_INPUT_TARGET_TOKENS,
): AssembledBriefInput {
  const sysTokens = count(system);
  const lv: Levels = {
    specs: SPEC_DOC_LEVELS[0],
    callers: CALLERS_PER_SYMBOL_LEVELS[0],
    body: BODY_CHAR_LEVELS[0],
    intent: INTENT_LEVELS[0],
    files: FILE_STAT_LEVELS[0],
    symbols: SYMBOL_CAP_LEVELS[0],
  };
  const measure = () => sysTokens + count(renderBriefUser(f, lv));

  // Stage = name + the level sequences it walks (in order) before the next stage.
  const stages: { name: string; steps: (() => void)[] }[] = [
    { name: 'specs', steps: SPEC_DOC_LEVELS.slice(1).map((v) => () => void (lv.specs = v)) },
    { name: 'callers', steps: CALLERS_PER_SYMBOL_LEVELS.slice(1).map((v) => () => void (lv.callers = v)) },
    {
      name: 'description',
      steps: [
        ...BODY_CHAR_LEVELS.slice(1).map((v) => () => void (lv.body = v)),
        ...INTENT_LEVELS.slice(1).map((v) => () => void (lv.intent = v)),
      ],
    },
    { name: 'file_stats', steps: FILE_STAT_LEVELS.slice(1).map((v) => () => void (lv.files = v)) },
    { name: 'symbols', steps: SYMBOL_CAP_LEVELS.slice(1).map((v) => () => void (lv.symbols = v)) },
  ];

  const trimmed: string[] = [];
  let tokens = measure();
  for (const stage of stages) {
    for (const step of stage.steps) {
      if (tokens <= targetTokens) break;
      step();
      const next = measure();
      // A level that removes nothing (fewer items than the cap) is not a trim.
      if (next < tokens && !trimmed.includes(stage.name)) trimmed.push(stage.name);
      tokens = next;
    }
    if (tokens <= targetTokens) break;
  }
  return { system, user: renderBriefUser(f, lv), inputTokens: tokens, trimmed };
}
