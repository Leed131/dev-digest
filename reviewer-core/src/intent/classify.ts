import type {
  IntentClassification,
  IntentPromptTokens,
  IntentSource,
  IntentSourceKind,
  IntentSourceStatus,
  LLMProvider,
  ReviewIntent,
  UnifiedDiff,
} from '@devdigest/shared';
import { IntentClassification as IntentClassificationSchema } from '@devdigest/shared';
import { INJECTION_GUARD, wrapUntrusted } from '../prompt.js';
import { ENGLISH_RETRY_MESSAGE, OUTPUT_LANGUAGE_RULE, isMostlyLatin } from '../language.js';

export { ENGLISH_RETRY_MESSAGE, isMostlyLatin };
import { sectionMeta, type PromptSection } from '../prompt-sections.js';

/**
 * Intent classifier — a separate, cheap model call that works out what a PR is
 * meant to do BEFORE the review runs.
 *
 * Inputs are PR text, already-fetched linked sources and a file + hunk-header
 * OUTLINE of the diff. Diff body lines (context / added / removed code) are
 * never sent: the outline keeps only paths, +/- counts and the `@@ -a,b +c,d @@`
 * range of each hunk. Pure: no I/O besides the injected LLM provider.
 */

/** Hunk headers listed per file / in total (the rest is summarised as a count). */
export const MAX_HEADERS_PER_FILE = 20;
export const MAX_HEADERS_TOTAL = 300;
/** Hard cap per source text, a second line of defence behind the caller's cap. */
const MAX_SOURCE_CHARS = 4000;
const MAX_REF_CHARS = 120;

/** Author-derived refs reach headings and labels outside `<untrusted>`: keep plain characters only. */
export function safeRef(ref: string): string {
  return ref.replace(/[^A-Za-z0-9._/#:-]/g, '_').slice(0, MAX_REF_CHARS);
}
/** Without any real context (body or a readable source) the model cannot be sure. */
export const NO_CONTEXT_CONFIDENCE_CAP = 0.4;
export const FALLBACK_CONFIDENCE = 0.1;

const INTENT_SYSTEM_PROMPT = [
  'You are a pull-request intent classifier. Before a code review runs, you work out what the pull request is MEANT to do.',
  'You see the PR title and description, the text of linked sources (issues, specs, documents) and an outline of the change: file paths, added/removed line counts and hunk ranges. You do NOT see the code itself.',
  'Return JSON with:',
  '- summary: one or two sentences — what the PR is meant to achieve and why.',
  '- in_scope: short items the PR is expected to change.',
  '- out_of_scope: short items the PR is explicitly NOT meant to change, or work that would be unrelated to its purpose (use [] when nothing is stated).',
  '- confidence: 0..1 — how sure you are about the intent. Use a low value when the description is empty, vague or contradicts the file outline.',
  '- missing_context: things you could not determine, or sources that were referenced but are unavailable. Never invent the content of a source you were not given.',
  'Base every statement on the supplied text. If something is not stated, say it is unknown instead of guessing.',
  'Write every field in English, whatever the language of the inputs. Code identifiers and file paths stay as they are.',
].join('\n');

/** Confidence cap and note when the model still answered in another language. */
export const NON_ENGLISH_CONFIDENCE_CAP = 0.3;
export const NON_ENGLISH_NOTE = 'The classifier answered in a language other than English; treat this intent with care';

/** All human-readable text of a classification, for the language check. */
export function classificationText(c: IntentClassification): string {
  return [c.summary, ...c.in_scope, ...c.out_of_scope, ...c.missing_context].join(' ');
}

export interface IntentSourceInput {
  kind: IntentSourceKind;
  /** Display reference (e.g. `#12`, `specs/plan.md`, `https://host/path` without query). */
  ref: string;
  status: IntentSourceStatus;
  /** Source text (already length-capped by the caller); ignored unless status is ok/truncated. */
  text?: string;
}

export interface ClassifyIntentInput {
  title: string;
  /** PR description; may be empty. */
  body: string;
  sources: IntentSourceInput[];
  diff: UnifiedDiff;
  llm: LLMProvider;
  model: string;
  sessionId?: string;
  maxRetries?: number;
}

export interface ClassifyIntentResult {
  intent: ReviewIntent;
  tokensIn: number;
  tokensOut: number;
  costUsd: number | null;
  /** Estimated prompt tokens per section (chars / 4). */
  promptTokens: IntentPromptTokens;
  /** Per-section prompt metadata (names, kinds, sizes; no content). */
  sections: PromptSection[];
  /** True when the model call failed and the fallback intent was returned. */
  failed: boolean;
  /** Error class name on failure (never the message). */
  errorName?: string;
  /** Coarse, safe category of the failure (the raw message is never kept). */
  errorReason?: IntentFailureReason;
}

/**
 * Why the classifier call failed, derived from the HTTP status and a few
 * well-known phrases. Only this enum leaves the engine: provider messages can
 * echo prompt text or account details, so they are never logged or returned.
 */
export type IntentFailureReason =
  | 'structured_output'
  | 'rate_limited'
  | 'auth'
  | 'credits'
  | 'model_unavailable'
  | 'timeout'
  | 'unknown';

export function intentFailureReason(e: unknown): IntentFailureReason {
  const status = typeof (e as { status?: unknown })?.status === 'number' ? (e as { status: number }).status : null;
  const msg = e instanceof Error ? e.message : String(e ?? '');
  if (status === 429 || /rate.?limit|too many requests/i.test(msg)) return 'rate_limited';
  if (status === 401 || status === 403 || /unauthori[sz]ed|invalid api key|no auth/i.test(msg)) return 'auth';
  if (status === 402 || /insufficient credits|payment required/i.test(msg)) return 'credits';
  if (status === 404 || /no endpoints|model not found|not a valid model/i.test(msg)) return 'model_unavailable';
  if (/timed? ?out|etimedout|aborted/i.test(msg)) return 'timeout';
  if (status === 400 || /json_schema|structured|response_format|schema validation|no choices/i.test(msg)) {
    return 'structured_output';
  }
  return 'unknown';
}

/** Rough token estimate (chars / 4) — reviewer-core has no tokenizer. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export interface FileOutline {
  path: string;
  additions: number;
  deletions: number;
  /** `@@ -a,b +c,d @@` lines only — the trailing function-context text is dropped. */
  headers: string[];
}

const HUNK_HEADER = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/;

/**
 * Hunk headers per file, read from `diff.raw` (`DiffHunk` carries line numbers
 * only). A body line always starts with ' ', '+', '-' or '\', so a line that
 * starts with `@@` is a header.
 */
export function hunkHeaders(diff: UnifiedDiff): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let current: string | null = null;
  for (const line of diff.raw.split('\n')) {
    if (line.startsWith('diff --git ')) {
      const m = / b\/(.+)$/.exec(line);
      current = m ? m[1]! : null;
      if (current && !out.has(current)) out.set(current, []);
    } else if (current && line.startsWith('@@')) {
      const h = HUNK_HEADER.exec(line);
      if (h) out.get(current)!.push(h[0]);
    }
  }
  return out;
}

export function fileOutline(diff: UnifiedDiff): FileOutline[] {
  const headers = hunkHeaders(diff);
  return diff.files.map((f) => ({
    path: f.path,
    additions: f.additions,
    deletions: f.deletions,
    headers: headers.get(f.path) ?? [],
  }));
}

function renderOutline(files: FileOutline[]): string {
  if (files.length === 0) return '(no changed files)';
  let budget = MAX_HEADERS_TOTAL;
  const lines: string[] = [];
  for (const f of files) {
    lines.push(`${f.path} (+${f.additions}/-${f.deletions})`);
    const take = Math.min(MAX_HEADERS_PER_FILE, f.headers.length, Math.max(budget, 0));
    for (const h of f.headers.slice(0, take)) lines.push(`  ${h}`);
    budget -= take;
    const rest = f.headers.length - take;
    if (rest > 0) lines.push(`  … ${rest} more hunk(s)`);
  }
  return lines.join('\n');
}

function sourceBlock(s: IntentSourceInput): string {
  const usable = (s.status === 'ok' || s.status === 'truncated') && s.text && s.text.trim().length > 0;
  const text = usable ? s.text!.slice(0, MAX_SOURCE_CHARS) : '';
  return wrapUntrusted(
    `source:${s.kind}:${safeRef(s.ref)}`,
    usable ? text : `(${s.status === 'ok' ? 'unavailable' : s.status}: content not available)`,
  );
}

export interface IntentPrompt {
  messages: { role: 'system' | 'user'; content: string }[];
  promptTokens: IntentPromptTokens;
  sources: IntentSource[];
  /** Section metadata only: link sources are named by index + kind, never by ref. */
  sections: PromptSection[];
}

/** Build the classifier messages. Every author- or repo-derived part is delimiter-wrapped. */
export function buildIntentPrompt(
  input: Pick<ClassifyIntentInput, 'title' | 'body' | 'sources' | 'diff'>,
): IntentPrompt {
  const title = input.title.replace(/\s+/g, ' ').trim().slice(0, 300);
  const body = input.body.trim().slice(0, MAX_SOURCE_CHARS);

  const titleSection = `## Pull request title\n${wrapUntrusted('pr-title', title || '(empty)')}`;
  const bodySection = `## Pull request description\n${wrapUntrusted('pr-description', body || '(empty)')}`;
  const sourceSections = input.sources.map(
    (s) => `## Linked source (${s.kind} ${safeRef(s.ref)}, ${s.status})\n${sourceBlock(s)}`,
  );
  const filesSection = `## Changed files and hunk ranges (no code)\n${wrapUntrusted(
    'file-outline',
    renderOutline(fileOutline(input.diff)),
  )}`;

  const user = [titleSection, bodySection, ...sourceSections, filesSection].join('\n\n');
  const system = `${INTENT_SYSTEM_PROMPT}\n\n${INJECTION_GUARD}\n\n${OUTPUT_LANGUAGE_RULE}`;

  const sourcesTokens = sourceSections.reduce((n, s) => n + estimateTokens(s), 0);
  const promptTokens: IntentPromptTokens = {
    title: estimateTokens(titleSection),
    body: estimateTokens(bodySection),
    sources: sourcesTokens,
    files: estimateTokens(filesSection),
    total: estimateTokens(system) + estimateTokens(user),
  };

  const sources: IntentSource[] = [
    {
      kind: 'pr',
      ref: body ? 'title+body' : 'title',
      status: 'ok',
      chars: title.length + body.length,
    },
    ...input.sources.map((s) => ({
      kind: s.kind,
      ref: s.ref,
      status: s.status,
      chars: s.status === 'ok' || s.status === 'truncated' ? (s.text ?? '').slice(0, MAX_SOURCE_CHARS).length : 0,
    })),
  ];

  const sections: PromptSection[] = [
    sectionMeta('system', 'system', 'trusted', system),
    sectionMeta('pr-title', 'pr-meta', 'untrusted', titleSection),
    sectionMeta('pr-description', 'pr-description', 'untrusted', bodySection),
    ...sourceSections.map((t, i) => sectionMeta(`source-${i}:${input.sources[i]!.kind}`, 'linked-source', 'untrusted', t)),
    sectionMeta('file-outline', 'file-outline', 'untrusted', filesSection),
  ];

  return {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    promptTokens,
    sources,
    sections,
  };
}

/**
 * Post-process the model output in code, never trusting the model for these:
 *  - `sources` come from what was actually read;
 *  - failed sources are merged into `missing_context`;
 *  - confidence is capped when there was no body and no readable source.
 */
export function finalizeIntent(
  model: IntentClassification,
  input: Pick<ClassifyIntentInput, 'body'>,
  sources: IntentSource[],
): ReviewIntent {
  const missing = [...model.missing_context];
  for (const s of sources) {
    if (s.status === 'ok') continue;
    const note =
      s.status === 'truncated'
        ? `Source ${safeRef(s.ref)} was truncated`
        : `Source ${safeRef(s.ref)} could not be read (${s.status})`;
    if (!missing.includes(note)) missing.push(note);
  }
  const hasContext =
    input.body.trim().length > 0 ||
    sources.some((s) => s.kind !== 'pr' && (s.status === 'ok' || s.status === 'truncated'));
  const clamped = Math.min(1, Math.max(0, model.confidence));
  const confidence = hasContext ? clamped : Math.min(clamped, NO_CONTEXT_CONFIDENCE_CAP);
  return {
    summary: model.summary,
    in_scope: model.in_scope,
    out_of_scope: model.out_of_scope,
    confidence,
    missing_context: missing,
    sources,
  };
}

export async function classifyIntent(input: ClassifyIntentInput): Promise<ClassifyIntentResult> {
  const prompt = buildIntentPrompt(input);
  const call = (messages: { role: 'system' | 'user' | 'assistant'; content: string }[]) =>
    input.llm.completeStructured<IntentClassification>({
      model: input.model,
      schema: IntentClassificationSchema,
      schemaName: 'IntentClassification',
      messages,
      temperature: 0,
      maxRetries: input.maxRetries ?? 1,
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    });
  try {
    let res = await call(prompt.messages);
    let tokensIn = res.tokensIn;
    let tokensOut = res.tokensOut;
    let costUsd = res.costUsd;
    // Language guard: one retry when the answer is not in English.
    if (!isMostlyLatin(classificationText(res.data))) {
      const retry = await call([
        ...prompt.messages,
        { role: 'assistant', content: JSON.stringify(res.data) },
        { role: 'user', content: ENGLISH_RETRY_MESSAGE },
      ]);
      tokensIn += retry.tokensIn;
      tokensOut += retry.tokensOut;
      costUsd = costUsd == null || retry.costUsd == null ? (costUsd ?? retry.costUsd) : costUsd + retry.costUsd;
      res = retry;
    }
    const intent = finalizeIntent(res.data, input, prompt.sources);
    if (!isMostlyLatin(classificationText(res.data))) {
      intent.confidence = Math.min(intent.confidence, NON_ENGLISH_CONFIDENCE_CAP);
      intent.missing_context.push(NON_ENGLISH_NOTE);
    }
    res = { ...res, tokensIn, tokensOut, costUsd };
    return {
      intent,
      tokensIn: res.tokensIn,
      tokensOut: res.tokensOut,
      costUsd: res.costUsd,
      promptTokens: prompt.promptTokens,
      sections: prompt.sections,
      failed: false,
    };
  } catch (e) {
    const missing = ['Intent classifier failed; scope is unknown'];
    for (const s of prompt.sources) {
      if (s.status !== 'ok') missing.push(`Source ${safeRef(s.ref)} could not be read (${s.status})`);
    }
    return {
      intent: {
        summary: 'Intent could not be derived.',
        in_scope: [],
        out_of_scope: [],
        confidence: FALLBACK_CONFIDENCE,
        missing_context: missing,
        sources: prompt.sources,
      },
      tokensIn: 0,
      tokensOut: 0,
      costUsd: null,
      promptTokens: prompt.promptTokens,
      sections: prompt.sections,
      failed: true,
      errorName: e instanceof Error ? e.name : 'Error',
      errorReason: intentFailureReason(e),
    };
  }
}
