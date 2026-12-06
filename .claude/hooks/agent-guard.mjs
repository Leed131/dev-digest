#!/usr/bin/env node
/**
 * agent-guard (Claude Code PreToolUse hook for subagents).
 *
 *   node .claude/hooks/agent-guard.mjs <profile>      (JSON on stdin)
 *
 * Enforces write limits of a subagent in code, not only in prompt text.
 * Wired in the agent frontmatter (`hooks: PreToolUse`). Exit code 2 = block.
 *
 * Profiles:
 *   tests     write only test files; Bash: module typecheck/test, vitest run, read-only git
 *   docs      write only documentation files; Bash: read-only git
 *   readonly  no writes; Bash: read-only git
 *   verify    no writes; Bash: read-only git + module typecheck/test/lint
 *   spec      write only specs/<YYYY-MM-DD>-<feature>/spec.md (root or module); no Bash
 *
 * Deny by default and FAIL CLOSED (unlike self-review-gate.mjs): malformed JSON,
 * an unknown profile, an unknown tool, a path outside the project root or a
 * command that is not on the allowlist all block.
 *
 * Residual risk: vitest executes test code, so a test file can still run
 * arbitrary code. Accepted; see .claude/agents/README.md ("Hooks").
 *
 * Plain Node, no dependencies, so it runs on Windows too.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

const root = resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd());
const profile = process.argv[2];

function block(msg) {
  console.error(`Blocked by agent-guard (${profile ?? 'no profile'}): ${msg}`);
  process.exit(2);
}

/** Minimal glob -> RegExp: `**` any depth, `*` within a segment, `?`, `{a,b}`. */
export function globToRegex(glob) {
  let re = '';
  let braces = 0;
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          re += '(?:.*/)?'; // `**/` matches zero or more directories
        } else {
          re += '.*';
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') re += '[^/]';
    else if (c === '{') {
      braces++;
      re += '(?:';
    } else if (c === '}' && braces > 0) {
      braces--;
      re += ')';
    } else if (c === ',' && braces > 0) re += '|';
    else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}
const matchesAny = (globs, p) => globs.some((g) => globToRegex(g).test(p));

const TEST_PATHS = [
  'client/src/**/*.test.{ts,tsx}',
  'client/src/test/**',
  'server/test/**',
  'server/src/**/*.test.ts',
  'reviewer-core/test/**',
  'e2e/specs/*.flow.json',
];
const DOC_PATHS = [
  'docs/**/*.md',
  '*/docs/**/*.md',
  '*/specs/**/*.md',
  'README.md',
  '*/README.md',
  'AGENTS.md',
  '*/AGENTS.md',
];
const DOC_DENY = [
  '**/INSIGHTS.md',
  '**/CLAUDE.md',
  '.claude/**',
  '**/migrations/**',
  '**/vendor/**',
  '**/node_modules/**',
  '.git/**',
  '.env*',
  '**/.env*',
];
// spec-creator: exactly one feature spec file per feature folder, nothing else.
const SPEC_PATHS = ['specs/*/spec.md', '*/specs/*/spec.md'];
const WRITE_PROFILES = {
  tests: { allow: TEST_PATHS, deny: [] },
  docs: { allow: DOC_PATHS, deny: DOC_DENY },
  spec: { allow: SPEC_PATHS, deny: DOC_DENY },
};

/** Resolve to a root-relative POSIX path; follows symlinks of the deepest existing ancestor. */
function normalizePath(raw) {
  const abs = resolve(root, raw);
  let probe = abs;
  while (!existsSync(probe) && dirname(probe) !== probe) probe = dirname(probe);
  const realRoot = realpathSync(root);
  const realProbe = realpathSync(probe);
  const realAbs = resolve(realProbe, relative(probe, abs));
  const rel = relative(realRoot, realAbs);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) block(`path is outside the project root: ${raw}`);
  return rel.split(sep).join('/');
}

function checkWrite(input) {
  const cfg = WRITE_PROFILES[profile];
  if (!cfg) block('this profile has no write access.');
  const ti = input.tool_input ?? {};
  const raw = ti.file_path ?? ti.notebook_path;
  if (typeof raw !== 'string' || raw === '') block('no file path in the tool input.');
  const rel = normalizePath(raw);
  if (matchesAny(cfg.deny, rel)) block(`${rel} is a protected path.`);
  if (!matchesAny(cfg.allow, rel)) block(`${rel} is not writable for this profile.`);
}

const MODULES = '(?:client|server|reviewer-core|e2e)';
const ARG = '[A-Za-z0-9_./@:=,\\[\\]-]+';
const GIT_READ = new RegExp(`^git (?:status|diff|log|show|ls-files|rev-parse|blame|branch --show-current|merge-base)(?: ${ARG})*$`);
const CHECK = new RegExp(`^(?:pnpm|npm)(?: run)? (?:typecheck|test|lint)(?: ${ARG})*$`);
const VITEST = new RegExp(`^(?:(?:pnpm|npm) exec |npx )?vitest run(?: ${ARG})*$`);
const CHECK_NO_LINT = new RegExp(`^(?:pnpm|npm)(?: run)? (?:typecheck|test)(?: ${ARG})*$`);
const BASH_PROFILES = {
  tests: [GIT_READ, CHECK_NO_LINT, VITEST],
  docs: [GIT_READ],
  readonly: [GIT_READ],
  verify: [GIT_READ, CHECK, VITEST],
};
// Arguments that update snapshots, load foreign config or write files.
const BAD_ARG = /^(?:-u|--update\S*|--config\S*|-c|--root\S*|--dir\S*|--outputFile\S*|--output\S*|--exec\S*|--ext-diff|--open|--ui|--browser\S*)$/;

function checkBash(input) {
  const allow = BASH_PROFILES[profile];
  if (!allow) block('unknown profile.');
  let cmd = input.tool_input?.command;
  if (typeof cmd !== 'string' || cmd.trim() === '') block('empty command.');
  cmd = cmd.trim().replace(new RegExp(`^cd ${MODULES} && `), '');
  if (/[;|<>`&$\n\r\\(){}*?~!#"']/.test(cmd)) block('shell metacharacters are not allowed.');
  if (!allow.some((re) => re.test(cmd))) block(`command is not on the allowlist: ${cmd}`);
  for (const tok of cmd.split(' ')) if (BAD_ARG.test(tok)) block(`argument not allowed: ${tok}`);
}

function main() {
  if (!['tests', 'docs', 'readonly', 'verify', 'spec'].includes(profile)) block('unknown or missing profile.');
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    block('malformed hook payload (fail closed).');
  }
  if (!input || typeof input !== 'object') block('hook payload is not an object.');
  const tool = input.tool_name;
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') checkWrite(input);
  else if (tool === 'Bash') checkBash(input);
  else block(`tool not covered by the guard: ${String(tool)}`);
}

try {
  main();
} catch (e) {
  block(`internal error (fail closed): ${e?.message ?? e}`);
}
