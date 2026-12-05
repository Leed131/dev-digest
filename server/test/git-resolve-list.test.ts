import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, mkdir, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SimpleGitClient } from '../src/adapters/git/simple-git.js';
import { MockGitClient, MOCK_BRANCH_SHA } from '../src/adapters/mocks.js';

/** T4 — `resolveBranch` / `listFilesAt` on a real throwaway repo, plus the mock. */

const repo = { owner: 'o', name: 'r' };
let work: string;
let sha: string;
let git: SimpleGitClient;

const run = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, stdio: 'pipe' }).toString().trim();

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'dd-git-list-'));
  const dir = join(work, 'o', 'r');
  await mkdir(join(dir, 'docs'), { recursive: true });
  run(dir, 'init', '-q', '-b', 'main');
  run(dir, 'config', 'user.email', 't@example.com');
  run(dir, 'config', 'user.name', 't');
  await writeFile(join(dir, 'docs', 'a.md'), '12345678');
  await writeFile(join(dir, 'README.md'), 'x');
  await symlink('README.md', join(dir, 'link.md'));
  run(dir, 'add', '.');
  run(dir, 'commit', '-q', '-m', 'init');
  sha = run(dir, 'rev-parse', 'HEAD');
  git = new SimpleGitClient(work);
});

afterAll(async () => {
  await rm(work, { recursive: true, force: true });
});

describe('SimpleGitClient.resolveBranch / listFilesAt', () => {
  it('resolves a local branch to a full sha', async () => {
    expect(await git.resolveBranch(repo, 'main')).toBe(sha);
  });

  it('rejects unsafe or unknown branch names', async () => {
    for (const b of ['--all', 'a..b', 'a b', 'a:b', 'a^', 'a~1', 'a\\b', '']) {
      await expect(git.resolveBranch(repo, b)).rejects.toThrow(/unsafe/);
    }
    await expect(git.resolveBranch(repo, 'nope')).rejects.toThrow(/not found/);
  });

  it('lists blobs with sizes and skips symlinks', async () => {
    const files = await git.listFilesAt(repo, sha);
    expect(files).toEqual(
      expect.arrayContaining([
        { path: 'docs/a.md', size: 8 },
        { path: 'README.md', size: 1 },
      ]),
    );
    expect(files.find((f) => f.path === 'link.md')).toBeUndefined();
  });

  it('refuses a non-sha ref', async () => {
    await expect(git.listFilesAt(repo, 'main')).rejects.toThrow(/full commit sha/);
  });
});

describe('MockGitClient.resolveBranch / listFilesAt', () => {
  it('resolves any branch by default and records the call', async () => {
    const m = new MockGitClient();
    expect(await m.resolveBranch(repo, 'dev')).toBe(MOCK_BRANCH_SHA);
    expect(m.resolvedBranches).toEqual(['dev']);
  });

  it('rejects a branch missing from `branches`', async () => {
    const m = new MockGitClient({ branches: { main: 'c'.repeat(40) } });
    expect(await m.resolveBranch(repo, 'main')).toBe('c'.repeat(40));
    await expect(m.resolveBranch(repo, 'dev')).rejects.toThrow(/not found/);
  });

  it('lists the configured files with byte sizes', async () => {
    const m = new MockGitClient({ files: { 'docs/a.md': 'héllo' } });
    expect(await m.listFilesAt()).toEqual([{ path: 'docs/a.md', size: 6 }]);
  });
});
