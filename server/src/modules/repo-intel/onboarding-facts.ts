/**
 * Pure helpers for `RepoIntel.getOnboardingFacts`: manifest parsing (stack +
 * command candidates), README command extraction and directory-edge
 * aggregation. No I/O, no LLM — deterministic for the same input.
 */
import type { CommandCandidate, OnboardingDirEdge } from './types.js';

/** Basenames read as manifests (at depth 0 or 1). */
const MANIFEST_BASENAMES = new Set([
  'package.json',
  'pyproject.toml',
  'go.mod',
  'Cargo.toml',
  'Makefile',
  'docker-compose.yml',
  'docker-compose.yaml',
  'compose.yml',
  'compose.yaml',
]);

export const MAX_MANIFESTS = 12;
export const MAX_MANIFEST_CHARS = 40_000;
export const MAX_README_CHARS = 20_000;
const MAX_SCRIPTS_PER_MANIFEST = 12;
const MAX_README_COMMANDS = 15;
const MAX_COMMAND_CHARS = 200;

export interface ManifestInput {
  path: string;
  text: string;
}

/** Manifest paths to read: depth 0 first, then depth 1, alphabetical, capped. */
export function pickManifestPaths(treePaths: string[]): string[] {
  const hits = treePaths.filter((p) => {
    const parts = p.split('/');
    return parts.length <= 2 && MANIFEST_BASENAMES.has(parts[parts.length - 1] ?? '');
  });
  hits.sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  return hits.slice(0, MAX_MANIFESTS);
}

/** Root README path (case-insensitive `README`, `README.md`, `README.rst`, …), or null. */
export function pickReadmePath(treePaths: string[]): string | null {
  const hits = treePaths.filter((p) => !p.includes('/') && /^readme(\.[a-z]+)?$/i.test(p));
  hits.sort((a, b) => a.localeCompare(b));
  return hits[0] ?? null;
}

const EXT_LANG: Record<string, string> = {
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript',
  py: 'Python', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', rb: 'Ruby', php: 'PHP',
  cs: 'C#', swift: 'Swift', c: 'C', h: 'C', cpp: 'C++', cc: 'C++', scala: 'Scala', ex: 'Elixir',
};

/** Up to 4 languages by file count (≥ 3% of recognised source files), ties by name. */
export function languagesFromTree(treePaths: string[]): string[] {
  const counts = new Map<string, number>();
  let total = 0;
  for (const p of treePaths) {
    const dot = p.lastIndexOf('.');
    const lang = dot > 0 ? EXT_LANG[p.slice(dot + 1).toLowerCase()] : undefined;
    if (!lang) continue;
    counts.set(lang, (counts.get(lang) ?? 0) + 1);
    total += 1;
  }
  return [...counts.entries()]
    .filter(([, n]) => n / total >= 0.03)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4)
    .map(([l]) => l);
}

const JS_FRAMEWORKS: Record<string, string> = {
  next: 'Next.js', react: 'React', vue: 'Vue', svelte: 'Svelte', '@angular/core': 'Angular',
  fastify: 'Fastify', express: 'Express', '@nestjs/core': 'NestJS', koa: 'Koa', hono: 'Hono',
  'drizzle-orm': 'Drizzle', '@prisma/client': 'Prisma', typeorm: 'TypeORM', tailwindcss: 'Tailwind CSS',
  vitest: 'Vitest', jest: 'Jest', playwright: 'Playwright', typescript: 'TypeScript',
};

const PY_FRAMEWORKS: Array<[RegExp, string]> = [
  [/\bdjango\b/i, 'Django'], [/\bfastapi\b/i, 'FastAPI'], [/\bflask\b/i, 'Flask'],
  [/\bpytest\b/i, 'pytest'], [/\bsqlalchemy\b/i, 'SQLAlchemy'],
];

const SCRIPT_PRIORITY = ['dev', 'start', 'build', 'test', 'lint', 'typecheck', 'migrate', 'seed'];

function dirOf(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
}

function inDir(dir: string, command: string): string {
  return dir ? `cd ${dir} && ${command}` : command;
}

function packageManager(dir: string, treePaths: Set<string>): 'pnpm' | 'yarn' | 'npm' {
  const has = (f: string) => treePaths.has(dir ? `${dir}/${f}` : f) || treePaths.has(f);
  if (has('pnpm-lock.yaml')) return 'pnpm';
  if (has('yarn.lock')) return 'yarn';
  return 'npm';
}

function fromPackageJson(m: ManifestInput, tree: Set<string>): { stack: string[]; scripts: CommandCandidate[] } {
  let json: { scripts?: Record<string, unknown>; dependencies?: Record<string, unknown>; devDependencies?: Record<string, unknown> };
  try {
    json = JSON.parse(m.text);
  } catch {
    return { stack: [], scripts: [] };
  }
  if (!json || typeof json !== 'object') return { stack: [], scripts: [] };
  const dir = dirOf(m.path);
  const pm = packageManager(dir, tree);
  const deps = { ...(json.devDependencies ?? {}), ...(json.dependencies ?? {}) };
  const stack = Object.keys(JS_FRAMEWORKS)
    .filter((k) => k in deps)
    .map((k) => JS_FRAMEWORKS[k]!);
  const names = Object.keys(json.scripts ?? {}).filter((n) => typeof json.scripts?.[n] === 'string');
  names.sort((a, b) => {
    const ia = SCRIPT_PRIORITY.indexOf(a);
    const ib = SCRIPT_PRIORITY.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  const scripts: CommandCandidate[] = [{ command: inDir(dir, `${pm} install`), source: m.path }];
  for (const n of names.slice(0, MAX_SCRIPTS_PER_MANIFEST)) {
    scripts.push({ command: inDir(dir, pm === 'yarn' ? `yarn ${n}` : `${pm} run ${n}`), source: m.path });
  }
  return { stack, scripts };
}

function fromPyproject(m: ManifestInput): { stack: string[]; scripts: CommandCandidate[] } {
  const stack = ['Python', ...PY_FRAMEWORKS.filter(([re]) => re.test(m.text)).map(([, n]) => n)];
  const scripts: CommandCandidate[] = [];
  const dir = dirOf(m.path);
  const poetry = /\[tool\.poetry/.test(m.text);
  scripts.push({ command: inDir(dir, poetry ? 'poetry install' : 'pip install -e .'), source: m.path });
  if (/\bpytest\b/i.test(m.text)) scripts.push({ command: inDir(dir, 'pytest'), source: m.path });
  let inScripts = false;
  for (const line of m.text.split(/\r?\n/)) {
    const header = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (header) {
      inScripts = header[1] === 'project.scripts' || header[1] === 'tool.poetry.scripts';
      continue;
    }
    const kv = inScripts ? line.match(/^\s*([A-Za-z0-9_.-]+)\s*=/) : null;
    if (kv) scripts.push({ command: inDir(dir, kv[1]!), source: m.path });
  }
  return { stack, scripts: scripts.slice(0, MAX_SCRIPTS_PER_MANIFEST) };
}

function fromMakefile(m: ManifestInput): CommandCandidate[] {
  const dir = dirOf(m.path);
  const targets: string[] = [];
  for (const line of m.text.split(/\r?\n/)) {
    const t = line.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*:(?!=)/);
    if (t && !targets.includes(t[1]!)) targets.push(t[1]!);
  }
  targets.sort((a, b) => {
    const ia = SCRIPT_PRIORITY.indexOf(a);
    const ib = SCRIPT_PRIORITY.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  return targets
    .slice(0, MAX_SCRIPTS_PER_MANIFEST)
    .map((t) => ({ command: inDir(dir, `make ${t}`), source: m.path }));
}

/** Stack labels + command candidates from the manifests that exist in the tree. */
export function parseManifests(
  manifests: ManifestInput[],
  treePaths: string[],
): { stack: string[]; scripts: CommandCandidate[] } {
  const tree = new Set(treePaths);
  const stack = new Set<string>(languagesFromTree(treePaths));
  const scripts: CommandCandidate[] = [];
  for (const m of manifests) {
    const base = m.path.split('/').pop() ?? '';
    const dir = dirOf(m.path);
    if (base === 'package.json') {
      const r = fromPackageJson(m, tree);
      r.stack.forEach((s) => stack.add(s));
      scripts.push(...r.scripts);
    } else if (base === 'pyproject.toml') {
      const r = fromPyproject(m);
      r.stack.forEach((s) => stack.add(s));
      scripts.push(...r.scripts);
    } else if (base === 'go.mod') {
      stack.add('Go');
      scripts.push(
        { command: inDir(dir, 'go build ./...'), source: m.path },
        { command: inDir(dir, 'go test ./...'), source: m.path },
      );
    } else if (base === 'Cargo.toml') {
      stack.add('Rust');
      scripts.push(
        { command: inDir(dir, 'cargo build'), source: m.path },
        { command: inDir(dir, 'cargo test'), source: m.path },
      );
      if (tree.has(dir ? `${dir}/src/main.rs` : 'src/main.rs')) {
        scripts.push({ command: inDir(dir, 'cargo run'), source: m.path });
      }
    } else if (base === 'Makefile') {
      stack.add('Make');
      scripts.push(...fromMakefile(m));
    } else if (/^(docker-)?compose\.ya?ml$|^docker-compose\.ya?ml$/.test(base)) {
      stack.add('Docker Compose');
      scripts.push({ command: inDir(dir, 'docker compose up'), source: m.path });
    }
  }
  return { stack: [...stack], scripts: dedupeCommands(scripts) };
}

const README_COMMAND_START =
  /^(npm|pnpm|yarn|npx|bun|deno|make|docker|docker-compose|cargo|go|python3?|pip3?|poetry|uv|bundle|rails|rake|mvn|gradle|\.\/\S+|composer|php|dotnet)\b/;

/** Shell commands from fenced code blocks of a README (capped, deduplicated). */
export function extractReadmeCommands(readme: string, source = 'README.md'): CommandCandidate[] {
  const out: CommandCandidate[] = [];
  let inFence = false;
  let shellFence = false;
  for (const raw of readme.split(/\r?\n/)) {
    const fence = raw.match(/^\s*```+\s*([A-Za-z]*)/);
    if (fence) {
      inFence = !inFence;
      shellFence = inFence && (fence[1] === '' || /^(sh|bash|shell|console|zsh)$/i.test(fence[1]!));
      continue;
    }
    if (!inFence || !shellFence) continue;
    const line = raw.trim().replace(/^[$>]\s+/, '');
    if (!line || line.startsWith('#') || line.length > MAX_COMMAND_CHARS) continue;
    if (README_COMMAND_START.test(line)) out.push({ command: line, source });
  }
  return dedupeCommands(out).slice(0, MAX_README_COMMANDS);
}

export function dedupeCommands(list: CommandCandidate[]): CommandCandidate[] {
  const seen = new Set<string>();
  const out: CommandCandidate[] = [];
  for (const c of list) {
    if (seen.has(c.command)) continue;
    seen.add(c.command);
    out.push(c);
  }
  return out;
}

/**
 * Collapse file-level import edges into directory-level edges. Depth 1 (first
 * path segment) by default; when the edges span ≤ 2 first-level directories
 * and paths are deeper, depth 2 gives a more useful picture (e.g. everything
 * under `src/`). Root files map to `.`; self edges are dropped. Sorted by
 * weight desc, then `from`, then `to` (deterministic).
 */
export function aggregateDirEdges(
  edges: Array<{ fromFile: string; toFile: string }>,
): OnboardingDirEdge[] {
  const top = (p: string, depth: number): string => {
    const parts = p.split('/');
    return parts.length <= depth ? (parts.length === 1 ? '.' : parts.slice(0, -1).join('/')) : parts.slice(0, depth).join('/');
  };
  const firstLevel = new Set<string>();
  let deep = false;
  for (const e of edges) {
    firstLevel.add(top(e.fromFile, 1));
    firstLevel.add(top(e.toFile, 1));
    if (e.fromFile.split('/').length >= 3) deep = true;
  }
  const depth = firstLevel.size <= 2 && deep ? 2 : 1;
  const weights = new Map<string, OnboardingDirEdge>();
  for (const e of edges) {
    const from = top(e.fromFile, depth);
    const to = top(e.toFile, depth);
    if (from === to) continue;
    const key = `${from}\u0000${to}`;
    const cur = weights.get(key);
    if (cur) cur.weight += 1;
    else weights.set(key, { from, to, weight: 1 });
  }
  return [...weights.values()].sort(
    (a, b) => b.weight - a.weight || a.from.localeCompare(b.from) || a.to.localeCompare(b.to),
  );
}
