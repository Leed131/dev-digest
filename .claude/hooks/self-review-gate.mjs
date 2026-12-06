#!/usr/bin/env node
/**
 * pr-self-review gate (Claude Code PreToolUse hook + recorder).
 *
 *   node .claude/hooks/self-review-gate.mjs record --verdict READY --critical 0
 *     Called at the end of /pr-self-review. Stores the verdict for the CURRENT
 *     branch diff (fingerprint = hash of everything that differs from the
 *     merge-base with origin/main: committed, staged, unstaged and untracked).
 *
 *   node .claude/hooks/self-review-gate.mjs            (hook mode, JSON on stdin)
 *     Blocks opening, pushing or merging a PR (`gh pr create|merge`,
 *     `git push`, GitHub MCP create/merge) unless a READY verdict with
 *     0 CRITICAL exists for exactly this diff. Exit code 2 = block.
 *
 * Deterministic: no model involved. Plain Node so it runs on Windows too.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const stateFile = join(root, '.devdigest', 'cache', 'self-review.json');
const git = (args, env) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 });

/** Hash of the working tree vs the merge-base, the same before and after committing. */
export function fingerprint() {
  let base = 'HEAD';
  try {
    base = git(['merge-base', 'HEAD', 'origin/main']).trim();
  } catch {
    /* no origin/main: compare with HEAD */
  }
  const realIndex = join(root, git(['rev-parse', '--git-path', 'index']).trim());
  const tmpIndex = join(tmpdir(), `self-review-index-${process.pid}`);
  try {
    if (existsSync(realIndex)) copyFileSync(realIndex, tmpIndex);
    const env = { GIT_INDEX_FILE: tmpIndex };
    git(['add', '-A'], env); // temp index only: the real index is untouched
    // Blob ids instead of the patch text: same fingerprint semantics, and a
    // branch that carries large binaries (e.g. a demo video) no longer
    // overflows maxBuffer (ENOBUFS).
    const diff = git(['diff', '--cached', '--raw', '--full-index', '--no-renames', base], env);
    return { base, hash: createHash('sha256').update(diff).digest('hex'), empty: diff.length === 0 };
  } finally {
    rmSync(tmpIndex, { force: true });
  }
}

function record(argv) {
  const verdict = argv[argv.indexOf('--verdict') + 1];
  const critical = Number(argv[argv.indexOf('--critical') + 1]);
  if (!['READY', 'FIX_FIRST'].includes(verdict) || !Number.isInteger(critical)) {
    console.error('usage: record --verdict READY|FIX_FIRST --critical <n>');
    process.exit(1);
  }
  const fp = fingerprint();
  mkdirSync(join(root, '.devdigest', 'cache'), { recursive: true });
  writeFileSync(stateFile, JSON.stringify({ ...fp, verdict, critical, at: new Date().toISOString() }, null, 2));
  console.log(`pr-self-review verdict recorded: ${verdict} (${critical} CRITICAL) for diff ${fp.hash.slice(0, 12)}`);
}

const GATED_BASH = /\b(gh\s+pr\s+(create|merge)|git\s+push)\b/;
const GATED_TOOLS = /^mcp__github__(create_pull_request|merge_pull_request)$/;

function isGated(input) {
  if (input.tool_name === 'Bash') return GATED_BASH.test(String(input.tool_input?.command ?? ''));
  return GATED_TOOLS.test(String(input.tool_name ?? ''));
}

function block(msg) {
  console.error(`Blocked by pr-self-review gate: ${msg}`);
  process.exit(2);
}

function hook() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    return; // not our payload: never block on a parse error
  }
  if (!isGated(input)) return;
  if (!existsSync(stateFile)) block('run /pr-self-review first (no verdict recorded for this branch).');
  const state = JSON.parse(readFileSync(stateFile, 'utf8'));
  const fp = fingerprint();
  if (fp.empty) return; // nothing to review
  if (state.hash !== fp.hash) block('the diff changed since the last /pr-self-review. Run it again.');
  if (state.verdict !== 'READY' || state.critical > 0) {
    block(`last /pr-self-review verdict is ${state.verdict} with ${state.critical} CRITICAL. Fix them and re-run it.`);
  }
}

if (process.argv[2] === 'record') record(process.argv.slice(3));
else hook();
