import { ENGLISH_RETRY_MESSAGE, isMostlyLatin } from '../language.js';
import type {
  Finding,
  LLMProvider,
  PromptAssembly,
  Review,
  ReviewIntent,
  RunEventKind,
  UnifiedDiff,
} from '@devdigest/shared';
import { Review as ReviewSchema } from '@devdigest/shared';
import { assemblePrompt, type ProjectContextDoc } from '../prompt.js';
import type { PromptSection } from '../prompt-sections.js';
import { groundFindings, groundingSummary } from '../grounding.js';
import { applyIntentScope } from './scope.js';
import { reduceReviews, scoreFromFindings, sliceDiff, verdictFromFindings } from './reduce.js';

/**
 * reviewPullRequest — the review engine entry point.
 *
 * given (diff + resolved agent inputs + injected LLM) → grounded Review.
 *
 * This is the pure core lifted out of the server's `ReviewService.runOneAgent`:
 * assemble prompt → single-pass OR map-reduce per file → reduce → SHARED
 * citation-grounding gate. It performs NO I/O beyond the injected LLM provider
 * (no DB, GitHub, fs, memory retrieval, intent, or persistence) — those stay in
 * the caller (server persists + streams SSE; runner posts + writes an artifact).
 *
 * Skill bodies / memory / specs are RESOLVED strings here: the caller turns
 * AgentManifest skill slugs into bodies (DB in the studio, fs in the runner).
 */

/** Default map-reduce threshold (matches the server's FILE_MAP_THRESHOLD_LINES). */
export const DEFAULT_MAP_THRESHOLD_LINES = 400;
/** Default structured-output reprompt retries (matches REVIEW_MAX_RETRIES). */
export const DEFAULT_REVIEW_MAX_RETRIES = 2;

export type ReviewStrategy = 'auto' | 'single-pass' | 'map-reduce';
export type ReviewMode = 'single-pass' | 'map-reduce';

/** Progress event emitted during a review (server → SSE bus, runner → log). */
export interface ReviewEvent {
  kind: RunEventKind;
  msg: string;
  data?: unknown;
}

export interface ReviewInput {
  /** Agent system prompt (trusted). */
  systemPrompt: string;
  /** Model id understood by the injected provider (e.g. 'deepseek/deepseek-v4-flash'). */
  model: string;
  /** The PR's unified diff (already parsed; hunks carry new-side line numbers). */
  diff: UnifiedDiff;
  /** Injected LLM provider (OpenRouter in CI, OpenAI/Anthropic in the studio). */
  llm: LLMProvider;
  /** 'auto' (default) picks single-pass unless the diff is large + multi-file. */
  strategy?: ReviewStrategy;
  /** Resolved skill bodies (NOT slugs). */
  skills?: string[];
  /** Curated memory items. */
  memory?: string[];
  /** Project-context spec chunks (untrusted; delimiter-wrapped downstream). */
  specs?: ProjectContextDoc[];
  /** Paths of attached documents dropped by the context cap (one marker line in the prompt). */
  specsOmitted?: string[];
  /**
   * Optional callers-of-changed-symbols digest (T1.3). Untrusted; rendered
   * before the diff section. Empty/undefined → section omitted.
   */
  callers?: string;
  /**
   * Optional repo skeleton / map (T3). Untrusted; rendered before the project
   * context section. Empty/undefined → section omitted.
   */
  repoMap?: string;
  /** PR author's description/body (untrusted; truncated + delimiter-wrapped in
      the prompt). Empty/undefined → section omitted. */
  prDescription?: string;
  /** PR title (untrusted — author-controlled; delimiter-wrapped in the prompt). */
  prTitle?: string;
  /** PR author login (untrusted — author-controlled; delimiter-wrapped in the prompt). */
  prAuthor?: string;
  /**
   * Derived PR intent (separate classifier call, done by the caller). Injected
   * into the prompt and used to filter out-of-scope findings after grounding.
   */
  intent?: ReviewIntent;
  /**
   * TRUSTED task framing line, e.g. "Review pull request #482 …". Must not
   * contain author-controlled text — pass the title/author via `prTitle` /
   * `prAuthor` instead.
   */
  task?: string;
  /** Override the structured-output retry budget. */
  maxRetries?: number;
  /** Override the map-reduce line threshold. */
  mapThresholdLines?: number;
  /**
   * OpenRouter session id — forwarded on every LLM call so all chunks of this
   * review group into one session in the OpenRouter dashboard.
   */
  sessionId?: string;
  /**
   * Prompt-assembly observer, called once per chunk right before its LLM call.
   * Receives section METADATA only (names, sources, sizes), never prompt text
   * — except capped previews of trusted sections when `promptPreviewChars > 0`.
   */
  onPrompt?: (p: { chunk: string; sections: PromptSection[]; totalTokens: number }) => void;
  /** Preview length for system / skill sections in `onPrompt` (default 0 = none). */
  promptPreviewChars?: number;
  /** Progress sink. */
  onEvent?: (e: ReviewEvent) => void;
  /**
   * Cancellation checkpoint, called before each (expensive) chunk LLM call.
   * Supply a function that THROWS to abort mid-run (the caller owns the error
   * type, e.g. the server's RunCancelledError); the engine stays agnostic.
   */
  checkCancelled?: () => void;
}

export interface ReviewOutcome {
  /** The reduced, GROUNDED review (findings that survived the citation gate). */
  review: Review;
  /** Human-readable grounding summary, e.g. "3/4 passed". */
  grounding: string;
  /** Findings dropped by grounding, with reasons (for logs / "never go silent"). */
  dropped: { finding: Finding; reason: string }[];
  /** Findings removed by the intent scope filter (empty without a confident intent). */
  scopeDropped: { finding: Finding; reason: string }[];
  /** Which path ran. */
  mode: ReviewMode;
  /** Prompt assembly (for the run trace). Single-pass: the one call; map-reduce: the whole-diff assembly. */
  assembly: PromptAssembly;
  /** Per-chunk labels (for the run trace's tool_calls). */
  chunks: { label: string }[];
  tokensIn: number;
  tokensOut: number;
  costUsd: number | null;
  /** Joined raw model outputs (for the run trace). */
  raw: string;
}

function selectMode(strategy: ReviewStrategy, diff: UnifiedDiff, threshold: number): ReviewMode {
  if (strategy === 'single-pass') return 'single-pass';
  if (strategy === 'map-reduce') return diff.files.length > 1 ? 'map-reduce' : 'single-pass';
  // auto: map-reduce only when the diff is both large AND multi-file (else 1 call).
  const totalLines = diff.files.reduce((n, f) => n + f.additions + f.deletions, 0);
  return totalLines > threshold && diff.files.length > 1 ? 'map-reduce' : 'single-pass';
}

export async function reviewPullRequest(input: ReviewInput): Promise<ReviewOutcome> {
  const threshold = input.mapThresholdLines ?? DEFAULT_MAP_THRESHOLD_LINES;
  const maxRetries = input.maxRetries ?? DEFAULT_REVIEW_MAX_RETRIES;
  const mode = selectMode(input.strategy ?? 'auto', input.diff, threshold);
  const emit = (kind: RunEventKind, msg: string, data?: unknown) =>
    input.onEvent?.({ kind, msg, data });

  const promptParts = {
    system: input.systemPrompt,
    skills: input.skills,
    memory: input.memory,
    specs: input.specs,
    specsOmitted: input.specsOmitted,
    callers: input.callers,
    repoMap: input.repoMap,
    prDescription: input.prDescription,
    prTitle: input.prTitle,
    prAuthor: input.prAuthor,
    intent: input.intent,
    task: input.task,
    previewChars: input.promptPreviewChars ?? 0,
  };

  // Whole-diff assembly is the trace default; overwritten below for single-pass.
  let assembly: PromptAssembly = assemblePrompt({ ...promptParts, diff: input.diff.raw }).assembly;

  const chunks =
    mode === 'map-reduce'
      ? input.diff.files.map((f) => ({ label: f.path, diffText: sliceDiff(input.diff, f.path) }))
      : [{ label: 'all files', diffText: input.diff.raw }];

  emit(
    'info',
    mode === 'map-reduce'
      ? `Large diff → map-reduce over ${input.diff.files.length} files`
      : `Reviewing ${input.diff.files.length} changed file(s) in one pass`,
  );

  const partials: Review[] = [];
  let tokensIn = 0;
  let tokensOut = 0;
  let costUsd: number | null = 0;
  const raws: string[] = [];

  for (const chunk of chunks) {
    // Cancellation checkpoint — stop before the next (expensive) LLM call.
    input.checkCancelled?.();
    // 'map:' prefix only for the map-reduce path (one call per file). In
    // single-pass there is exactly one chunk (the whole diff) — don't mislabel it.
    emit(
      'tool',
      mode === 'map-reduce' ? `map: reviewing ${chunk.label}` : `Reviewing ${chunk.label} in one pass`,
      { file: chunk.label },
    );
    const a = assemblePrompt({ ...promptParts, diff: chunk.diffText });
    if (mode === 'single-pass') assembly = a.assembly;
    input.onPrompt?.({
      chunk: chunk.label,
      sections: a.sections,
      totalTokens: a.sections.reduce((n, x) => n + x.tokens, 0),
    });
    const call = (messages: typeof a.messages) =>
      input.llm.completeStructured<Review>({
        model: input.model,
        schema: ReviewSchema,
        schemaName: 'Review',
        messages,
        maxRetries,
        ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      });
    let res = await call(a.messages);
    tokensIn += res.tokensIn;
    tokensOut += res.tokensOut;
    costUsd = costUsd == null || res.costUsd == null ? null : costUsd + res.costUsd;
    // Language guard: one retry when the model answered in another language.
    if (!isMostlyLatin(reviewText(res.data))) {
      emit('info', `${chunk.label}: answer was not in English, asking again`);
      res = await call([
        ...a.messages,
        { role: 'assistant', content: res.raw || JSON.stringify(res.data) },
        { role: 'user', content: ENGLISH_RETRY_MESSAGE },
      ]);
      tokensIn += res.tokensIn;
      tokensOut += res.tokensOut;
      costUsd = costUsd == null || res.costUsd == null ? null : costUsd + res.costUsd;
    }
    raws.push(res.raw);
    partials.push(res.data);
    emit('result', `${chunk.label}: ${res.data.findings.length} candidate finding(s)`);
  }

  // The model's verdict and score are pre-grounding self-reports; both are
  // replaced below, so only the candidate count is logged here.
  const merged = reduceReviews(partials);
  emit('result', `Reduced to ${merged.findings.length} candidate finding(s)`);

  // SHARED citation-grounding gate (the only post-step; not duplicated per strategy).
  const ground = groundFindings(merged.findings, input.diff);
  const grounding = groundingSummary(ground);
  for (const d of ground.dropped) {
    emit('info', `grounding dropped "${d.finding.title}": ${d.reason}`);
  }
  // Intent scope filter (fail open without a confident intent), after grounding
  // and before scoring so score/verdict reflect what the user will see.
  const scoped = applyIntentScope(ground.kept, input.intent);
  for (const d of scoped.dropped) {
    emit('info', `scope dropped "${d.finding.title}": ${d.reason}`);
  }
  // Score AND verdict are derived from the findings that SURVIVED grounding
  // (not the model's self-reported values, which were produced before the gate
  // dropped anything) so the score, the verdict, the findings list and the
  // deterministic review event always agree.
  const score = scoreFromFindings(scoped.kept);
  const verdict = verdictFromFindings(scoped.kept);
  emit('result', `Citation grounding: ${grounding}; verdict=${verdict}, score=${score}`);

  return {
    review: { ...merged, findings: scoped.kept, score, verdict },
    grounding,
    dropped: ground.dropped,
    scopeDropped: scoped.dropped,
    mode,
    assembly,
    chunks: chunks.map((c) => ({ label: c.label })),
    tokensIn,
    tokensOut,
    costUsd,
    raw: raws.join('\n---\n'),
  };
}

/** All human-readable text of a review, for the language guard. */
export function reviewText(r: Review): string {
  return [
    r.summary,
    ...r.findings.flatMap((f) => [f.title, f.rationale, f.suggestion ?? '']),
  ].join(' ');
}
