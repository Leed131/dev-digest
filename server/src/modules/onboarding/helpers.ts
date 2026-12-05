/**
 * Pure onboarding helpers: reading path, critical paths, diagram, fact cap,
 * redaction, grounding, skeleton and DTO mapping. No I/O, no LLM, no Fastify.
 * The token counter is injected so this file stays pure.
 */
import type {
  OnboardingDiagram,
  OnboardingIndexInfo,
  OnboardingSections,
  OnboardingStatus,
  OnboardingTour,
} from '@devdigest/shared';
import { OnboardingTourStored } from '@devdigest/shared';
import { redactSecrets } from '../../platform/redact.js';
import { wrapUntrusted } from '../../platform/prompt.js';
import type {
  CommandCandidate,
  IndexState,
  OnboardingDirEdge,
  OnboardingFacts,
  OnboardingRankedRow,
} from '../repo-intel/types.js';
import {
  CAP_LEVELS,
  CRITICAL_PATH_SIZE,
  DIAGRAM_MAX_EDGES,
  EXCLUDED_PATH_FRAGMENTS,
  FACT_TOKEN_BUDGET,
  FALLBACK_COMMAND_COUNT,
  MAX_FIRST_TASKS,
  READING_PATH_SIZE,
  TOUR_VERSION,
} from './constants.js';
import type { OnboardingLlmOutput } from './llm-schema.js';

// ---------------------------------------------------------------------------
// Index state / mode decision (AC-19, AC-20)
// ---------------------------------------------------------------------------

/** Index status as shown to the client; `none` = no persisted index row. */
export function indexStatusOf(index: IndexState): OnboardingIndexInfo['status'] {
  if (index.degraded && index.degradedReason === 'no_data' && index.lastIndexedSha === '') {
    return 'none';
  }
  return index.status;
}

export function indexInfoOf(index: IndexState): OnboardingIndexInfo {
  return {
    status: indexStatusOf(index),
    files_indexed: index.filesIndexed,
    head_sha: index.lastIndexedSha || null,
  };
}

export type TourMode = { mode: 'llm' } | { mode: 'skeleton'; reason: string };

/**
 * AC-19: the LLM is called only for a `full`/`partial` index WITH stack and
 * script facts; anything else is a skeleton with a machine-readable reason.
 */
export function decideMode(facts: OnboardingFacts): TourMode {
  const status = indexStatusOf(facts.index);
  if (status !== 'full' && status !== 'partial') return { mode: 'skeleton', reason: `index_${status}` };
  if (facts.treeError) return { mode: 'skeleton', reason: facts.treeError };
  if (facts.stack.length === 0 || facts.scripts.length === 0) {
    return { mode: 'skeleton', reason: 'no_stack_or_scripts' };
  }
  return { mode: 'llm' };
}

/** Rank-driven parts (reading path, critical paths, diagram) need a usable index. */
function rankUsable(index: IndexState): boolean {
  const s = indexStatusOf(index);
  return s === 'full' || s === 'partial';
}

// ---------------------------------------------------------------------------
// Reading path (AC-8, AC-9, AC-10)
// ---------------------------------------------------------------------------

export function isExcludedPath(path: string): boolean {
  const lower = `/${path.toLowerCase()}`;
  return EXCLUDED_PATH_FRAGMENTS.some((f) => lower.includes(f));
}

export interface ReadingCandidate {
  path: string;
  /** PageRank x (1 + hotness). */
  score: number;
}

/**
 * Top files by `pagerank * (1 + hotness)`, excluding tests/generated/vendored.
 * Ties break by path so the same facts always give the same list.
 */
export function buildReadingPath(
  ranked: OnboardingRankedRow[],
  size = READING_PATH_SIZE,
): { items: ReadingCandidate[]; hotnessAvailable: boolean } {
  const items = ranked
    .filter((r) => !isExcludedPath(r.path))
    .map((r) => ({ path: r.path, score: r.pagerank * (1 + r.hotness) }))
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path))
    .slice(0, size);
  return { items, hotnessAvailable: ranked.some((r) => r.hotness > 0) };
}

/** Deterministic one-line reasons, used when the LLM gives none (or is skipped). */
export function fallbackReadingWhy(rank: number): string {
  return `Ranked #${rank} by import-graph centrality.`;
}

// ---------------------------------------------------------------------------
// Critical paths (AC-11) and diagram (AC-12)
// ---------------------------------------------------------------------------

export interface CriticalCandidate {
  path: string;
  reason: string;
}

/** Files of the highest-ranked dependency chains, deduplicated, with a fallback reason. */
export function buildCriticalPaths(
  chains: string[][],
  fallback: ReadingCandidate[],
  size = CRITICAL_PATH_SIZE,
): CriticalCandidate[] {
  const out: CriticalCandidate[] = [];
  const seen = new Set<string>();
  for (const chain of chains) {
    chain.forEach((path, i) => {
      if (seen.has(path) || isExcludedPath(path)) return;
      seen.add(path);
      out.push({
        path,
        reason:
          i === 0
            ? `Top-ranked file; its dependency chain continues to ${chain[1] ?? 'its imports'}.`
            : `Imported by ${chain[i - 1]} in a top dependency chain.`,
      });
    });
  }
  if (out.length === 0) {
    for (const f of fallback.slice(0, 5)) {
      out.push({ path: f.path, reason: 'High import-graph centrality.' });
    }
  }
  return out.slice(0, size);
}

/** AC-12: boxes + arrows from top-level directory edges. Deterministic. */
export function buildDiagram(dirEdges: OnboardingDirEdge[]): OnboardingDiagram {
  const edges = dirEdges.slice(0, DIAGRAM_MAX_EDGES);
  const ids: string[] = [];
  for (const e of edges) {
    if (!ids.includes(e.from)) ids.push(e.from);
    if (!ids.includes(e.to)) ids.push(e.to);
  }
  return {
    nodes: ids.map((id) => ({ id, label: id })),
    edges: edges.map((e) => ({ from: e.from, to: e.to, weight: e.weight })),
  };
}

// ---------------------------------------------------------------------------
// Deterministic parts shared by ready and skeleton tours
// ---------------------------------------------------------------------------

export interface DeterministicParts {
  reading: ReadingCandidate[];
  critical: CriticalCandidate[];
  diagram: OnboardingDiagram;
  commands: CommandCandidate[];
  hotnessAvailable: boolean;
  /** Paths the LLM may cite (ranked rows + default-branch tree). */
  knownPaths: Set<string>;
}

export function buildDeterministicParts(facts: OnboardingFacts, chains: string[][]): DeterministicParts {
  const usable = rankUsable(facts.index);
  const { items: reading, hotnessAvailable } = usable
    ? buildReadingPath(facts.ranked)
    : { items: [], hotnessAvailable: false };
  const knownPaths = new Set<string>(facts.ranked.map((r) => r.path));
  for (const e of facts.tree ?? []) knownPaths.add(e.path);
  return {
    reading,
    critical: usable ? buildCriticalPaths(chains, reading) : [],
    diagram: usable ? buildDiagram(facts.dirEdges) : { nodes: [], edges: [] },
    commands: redactCandidates(facts.scripts),
    hotnessAvailable,
    knownPaths,
  };
}

// ---------------------------------------------------------------------------
// Redaction (AC-29) — reuses platform/redact.ts
// ---------------------------------------------------------------------------

/** Redact candidate commands BEFORE they reach the prompt, so exact-match grounding still works. */
export function redactCandidates(list: CommandCandidate[]): CommandCandidate[] {
  const seen = new Set<string>();
  const out: CommandCandidate[] = [];
  for (const c of list) {
    const command = redactSecrets(c.command);
    if (seen.has(command)) continue;
    seen.add(command);
    out.push({ command, source: c.source });
  }
  return out;
}

function redactDeep<T>(value: T): T {
  if (typeof value === 'string') return redactSecrets(value) as T;
  if (Array.isArray(value)) return value.map(redactDeep) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactDeep(v)])) as T;
  }
  return value;
}

/** Redact every text field of the sections before they are stored. */
export function redactSections(sections: OnboardingSections): OnboardingSections {
  return redactDeep(sections);
}

// ---------------------------------------------------------------------------
// Fact cap + prompt (AC-15, AC-16, AC-29)
// ---------------------------------------------------------------------------

export interface PromptFacts {
  /** User-message text; untrusted blocks are wrapped and secrets redacted. */
  text: string;
  /** N: ranked files whose facts reached the prompt. */
  filesConsidered: number;
  tokens: number;
  /** Command candidates actually shown (the LLM may only pick from these). */
  commands: CommandCandidate[];
  /** Reading + critical paths shown (the only paths the LLM is asked about). */
  paths: string[];
}

function renderFacts(
  facts: OnboardingFacts,
  det: DeterministicParts,
  level: (typeof CAP_LEVELS)[number],
): Omit<PromptFacts, 'tokens'> {
  const top = det.reading.slice(0, level.files);
  const endpointsBy = new Map(facts.endpoints.map((e) => [e.path, e.endpoints]));
  const commands = det.commands.slice(0, level.scripts);
  const lines: string[] = [];
  lines.push(`STACK: ${facts.stack.join(', ') || 'unknown'}`);
  lines.push(`INDEX: ${indexStatusOf(facts.index)}, ${facts.index.filesIndexed} files indexed`);
  lines.push(`HOTNESS: ${det.hotnessAvailable ? 'available' : 'unavailable (score = PageRank only)'}`);
  lines.push('', 'READING PATH CANDIDATES (path | score | endpoints):');
  for (const f of top) {
    const eps = (endpointsBy.get(f.path) ?? []).slice(0, level.endpointsPerFile).join('; ');
    lines.push(`- ${f.path} | ${f.score.toPrecision(3)}${eps ? ` | ${eps}` : ''}`);
  }
  const critical = det.critical.slice(0, CRITICAL_PATH_SIZE);
  lines.push('', 'CRITICAL PATH CANDIDATES (path):');
  for (const c of critical) lines.push(`- ${c.path}`);
  lines.push('', 'DIRECTORY IMPORT EDGES (from -> to, weight):');
  for (const e of det.diagram.edges.slice(0, level.edges)) lines.push(`- ${e.from} -> ${e.to} (${e.weight})`);
  lines.push('', 'COMMAND CANDIDATES (pick from these, copy EXACTLY):');
  commands.forEach((c, i) => lines.push(`${i + 1}. ${c.command}   [${c.source}]`));
  const blocks = [wrapUntrusted('repo-facts', redactSecrets(lines.join('\n')))];
  if (facts.readme && level.readmeChars > 0) {
    blocks.push(wrapUntrusted('readme', redactSecrets(facts.readme.slice(0, level.readmeChars))));
  }
  return {
    text: blocks.join('\n\n'),
    filesConsidered: top.length,
    commands,
    paths: [...new Set([...top.map((t) => t.path), ...critical.map((c) => c.path)])],
  };
}

/**
 * Build the facts message under the token budget: shrink readme, scripts,
 * endpoints and file count level by level until `countTokens(text)` fits.
 * `countTokens` is injected (tokenizer port) to keep this module pure.
 */
export function capPromptFacts(
  facts: OnboardingFacts,
  det: DeterministicParts,
  countTokens: (s: string) => number,
  budget = FACT_TOKEN_BUDGET,
): PromptFacts {
  let last: PromptFacts | undefined;
  for (const level of CAP_LEVELS) {
    const r = renderFacts(facts, det, level);
    last = { ...r, tokens: countTokens(r.text) };
    if (last.tokens <= budget) return last;
  }
  return last as PromptFacts;
}

// ---------------------------------------------------------------------------
// Grounding (AC-13, AC-17, AC-18)
// ---------------------------------------------------------------------------

const PATH_TOKEN = /[A-Za-z0-9_@.-]+(?:\/[A-Za-z0-9_@.-]+)+|[A-Za-z0-9_-]+\.[A-Za-z0-9]+/g;

/** Distinct known paths mentioned verbatim in free text. */
function pathsInText(text: string, known: Set<string>): string[] {
  const hits = new Set<string>();
  for (const m of text.matchAll(PATH_TOKEN)) if (known.has(m[0])) hits.add(m[0]);
  return [...hits];
}

/**
 * Merge the LLM output into the deterministic parts. Structure (which files,
 * their order, the diagram) stays deterministic; the LLM supplies prose,
 * reasons, a pick/order of command candidates and first tasks. Unknown paths
 * and commands are dropped; `grounded_count` counts verified files only.
 */
export function mergeLlmOutput(
  out: OnboardingLlmOutput,
  det: DeterministicParts,
  prompt: Pick<PromptFacts, 'commands'>,
): OnboardingSections {
  const whyByPath = new Map(out.reading_path.map((r) => [r.path, r.why]));
  const reasonByPath = new Map(out.critical_paths.map((r) => [r.path, r.reason]));
  const reading = det.reading.map((r, i) => ({
    path: r.path,
    score: r.score,
    why: whyByPath.get(r.path)?.trim() || fallbackReadingWhy(i + 1),
  }));
  const critical = det.critical.map((c) => ({
    path: c.path,
    reason: reasonByPath.get(c.path)?.trim() || c.reason,
  }));

  // Commands: exact match against the candidates shown; order = LLM order.
  const shown = new Map(prompt.commands.map((c) => [c.command, c]));
  const picked: Array<{ command: string; note: string; source: string }> = [];
  for (const r of out.run_locally) {
    const cand = shown.get(r.command);
    if (cand && !picked.some((p) => p.command === cand.command)) {
      picked.push({ command: cand.command, note: r.note.trim(), source: cand.source });
    }
  }
  if (picked.length === 0) {
    for (const c of prompt.commands.slice(0, FALLBACK_COMMAND_COUNT)) {
      picked.push({ command: c.command, note: '', source: c.source });
    }
  }

  const tasks = out.first_tasks.slice(0, MAX_FIRST_TASKS).map((t) => ({
    title: t.title.trim(),
    detail: t.detail.trim(),
    paths: [...new Set(t.paths.filter((p) => det.knownPaths.has(p)))],
  }));
  const taskPaths = new Set(tasks.flatMap((t) => t.paths));

  return {
    architecture: {
      prose: out.architecture.trim(),
      diagram: det.diagram,
      grounded_count: pathsInText(out.architecture, det.knownPaths).length,
    },
    critical_paths: { items: critical, grounded_count: critical.length },
    run_locally: {
      items: picked.map((p) => ({ command: p.command, note: p.note })),
      grounded_count: new Set(picked.map((p) => p.source)).size,
    },
    reading_path: { items: reading, grounded_count: reading.length },
    first_tasks: { items: tasks, grounded_count: taskPaths.size },
  };
}

// ---------------------------------------------------------------------------
// Skeleton (AC-14, AC-20, AC-21)
// ---------------------------------------------------------------------------

/** Deterministic architecture prose from facts only (no LLM). */
export function skeletonProse(facts: OnboardingFacts, det: DeterministicParts): string {
  const parts: string[] = [];
  if (facts.stack.length) parts.push(`Stack: ${facts.stack.join(', ')}.`);
  const dirs = new Set<string>();
  for (const e of facts.tree ?? []) {
    const i = e.path.indexOf('/');
    if (i > 0) dirs.add(e.path.slice(0, i));
  }
  if (dirs.size) parts.push(`Top-level directories: ${[...dirs].sort().slice(0, 12).join(', ')}.`);
  if (facts.tree) parts.push(`The default branch contains ${facts.tree.length} files.`);
  if (det.diagram.edges.length === 0) parts.push('Import-graph details are unavailable.');
  return parts.join(' ') || 'No repository facts are available yet.';
}

export interface AssembleInput {
  status: OnboardingStatus;
  reason: string | null;
  facts: OnboardingFacts;
  det: DeterministicParts;
  sections: OnboardingSections;
  filesConsidered: number;
  model: string | null;
  provider: string | null;
  tokensIn: number;
  tokensOut: number;
  costUsd: number | null;
  now: Date;
}

/** Final stored document: M = tree size (else indexed count); secrets redacted (AC-29). */
export function assembleStored(a: AssembleInput): OnboardingTourStored {
  return {
    version: TOUR_VERSION,
    status: a.status,
    reason: a.reason,
    head_sha: a.facts.index.lastIndexedSha || null,
    files_considered: a.filesConsidered,
    files_total: a.facts.tree?.length ?? a.facts.index.filesIndexed,
    files_indexed: a.facts.index.filesIndexed,
    hotness_available: a.det.hotnessAvailable,
    sections: redactSections(a.sections),
    model: a.model,
    provider: a.provider,
    tokens_in: a.tokensIn,
    tokens_out: a.tokensOut,
    cost_usd: a.costUsd,
    generated_at: a.now.toISOString(),
  };
}

/** Skeleton sections: deterministic only, `first_tasks` hidden (null). */
export function buildSkeletonSections(facts: OnboardingFacts, det: DeterministicParts): OnboardingSections {
  const reading = det.reading.map((r, i) => ({ path: r.path, score: r.score, why: fallbackReadingWhy(i + 1) }));
  const commands = det.commands.slice(0, FALLBACK_COMMAND_COUNT);
  return {
    architecture: { prose: skeletonProse(facts, det), diagram: det.diagram, grounded_count: 0 },
    critical_paths: { items: det.critical, grounded_count: det.critical.length },
    run_locally: {
      items: commands.map((c) => ({ command: c.command, note: '' })),
      grounded_count: new Set(commands.map((c) => c.source)).size,
    },
    reading_path: { items: reading, grounded_count: reading.length },
    first_tasks: { items: null, grounded_count: 0 },
  };
}

// ---------------------------------------------------------------------------
// Stored document + DTO (AC-23, AC-24)
// ---------------------------------------------------------------------------

/** Invalid or foreign JSON = no tour. */
export function parseStored(json: unknown): OnboardingTourStored | null {
  const r = OnboardingTourStored.safeParse(json);
  return r.success ? r.data : null;
}

/** `is_stale` is derived: the index head moved since the tour was generated. */
export function toTourDto(
  stored: OnboardingTourStored,
  repoFullName: string,
  currentHeadSha: string | null,
): OnboardingTour {
  return {
    ...stored,
    is_stale: currentHeadSha != null && stored.head_sha !== currentHeadSha,
    repo_full_name: repoFullName,
  };
}
