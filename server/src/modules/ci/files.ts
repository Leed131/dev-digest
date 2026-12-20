import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { CiFile } from '@devdigest/shared';
import { AppError } from '../../platform/errors.js';
import { DEVDIGEST_DIR, MEMORY_PATH, RUNNER_PREFIX, WORKFLOW_PATH } from './constants.js';

/** One file of the built agent-runner bundle, path relative to the dist dir. */
export interface RunnerFile {
  path: string;
  contents: string;
}

/** Read `agent-runner/dist/**`; AC-12 typed error when the bundle was never built. */
export function readRunnerBundle(dir: string): RunnerFile[] {
  if (!existsSync(join(dir, 'index.js'))) {
    throw new AppError(
      'ci_runner_missing',
      'CI runner bundle not built — build agent-runner and retry',
      409,
    );
  }
  const out: RunnerFile[] = [];
  const walk = (current: string) => {
    for (const name of readdirSync(current).sort()) {
      const full = join(current, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push({ path: relative(dir, full).split(sep).join('/'), contents: readFileSync(full, 'utf8') });
    }
  };
  walk(dir);
  return out;
}

export interface FileSetInput {
  agentSlug: string;
  manifestYaml: string;
  skills: { slug: string; body: string }[];
  runner: RunnerFile[];
  workflowYaml: string;
}

/**
 * AC-6 file set, in order: manifest, skills, empty memory, runner bundle,
 * workflow. Only the workflow is editable (AC-9).
 */
export function buildFileSet(input: FileSetInput): CiFile[] {
  return [
    {
      path: `${DEVDIGEST_DIR}/agents/${input.agentSlug}.yaml`,
      contents: input.manifestYaml,
      editable: false,
      kind: 'manifest',
    },
    ...input.skills.map(
      (s): CiFile => ({
        path: `${DEVDIGEST_DIR}/skills/${s.slug}.md`,
        contents: s.body,
        editable: false,
        kind: 'skill',
      }),
    ),
    { path: MEMORY_PATH, contents: '', editable: false, kind: 'memory' },
    ...input.runner.map(
      (r): CiFile => ({
        path: `${RUNNER_PREFIX}/${r.path}`,
        contents: r.contents,
        editable: false,
        kind: 'runner',
      }),
    ),
    { path: WORKFLOW_PATH, contents: input.workflowYaml, editable: true, kind: 'workflow' },
  ];
}

/** Unique, path-safe skill slugs in link order (`a`, `a-2`, …). */
export function uniqueSlugs(names: string[], slugify: (s: string) => string): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const base = slugify(name);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  });
}
