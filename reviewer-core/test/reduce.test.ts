/**
 * reduce.ts — sliceDiff (map chunks) and the deterministic verdict.
 */
import { describe, it, expect } from 'vitest';
import type { Finding, UnifiedDiff } from '@devdigest/shared';
import { sliceDiff, verdictFromFindings } from '../src/index.js';

const fooSection =
  'diff --git a/src/foo.ts b/src/foo.ts\n--- a/src/foo.ts\n+++ b/src/foo.ts\n@@ -1,1 +1,2 @@\n a\n+FOO';
const bakSection =
  'diff --git a/src/foo.ts.bak b/src/foo.ts.bak\n--- a/src/foo.ts.bak\n+++ b/src/foo.ts.bak\n@@ -1,1 +1,2 @@\n a\n+BAK';
const nestedSection =
  'diff --git a/lib/src/foo.ts b/lib/src/foo.ts\n--- a/lib/src/foo.ts\n+++ b/lib/src/foo.ts\n@@ -1,1 +1,2 @@\n a\n+NESTED';
const renameSection =
  'diff --git a/src/old.ts b/src/new.ts\nsimilarity index 90%\nrename from src/old.ts\nrename to src/new.ts\n--- a/src/old.ts\n+++ b/src/new.ts\n@@ -1,1 +1,2 @@\n a\n+RENAMED';

function diffOf(raw: string, paths: string[]): UnifiedDiff {
  return {
    raw,
    files: paths.map((path) => ({
      path,
      additions: 1,
      deletions: 0,
      hunks: [{ file: path, oldStart: 1, oldLines: 1, newStart: 1, newLines: 2, newLineNumbers: [1, 2] }],
    })),
  };
}

describe('sliceDiff', () => {
  const raw = [bakSection, fooSection, nestedSection, renameSection].join('\n');
  const diff = diffOf(raw, ['src/foo.ts.bak', 'src/foo.ts', 'lib/src/foo.ts', 'src/new.ts']);

  const cases: { path: string; has: string[]; hasNot: string[] }[] = [
    { path: 'src/foo.ts', has: ['+FOO'], hasNot: ['+BAK', '+NESTED', '+RENAMED'] },
    { path: 'src/foo.ts.bak', has: ['+BAK'], hasNot: ['+FOO', '+NESTED'] },
    { path: 'lib/src/foo.ts', has: ['+NESTED'], hasNot: ['+FOO', '+BAK'] },
    { path: 'src/new.ts', has: ['+RENAMED', 'rename from src/old.ts'], hasNot: ['+FOO'] },
  ];
  for (const c of cases) {
    it(`slices exactly '${c.path}'`, () => {
      const out = sliceDiff(diff, c.path);
      for (const s of c.has) expect(out).toContain(s);
      for (const s of c.hasNot) expect(out).not.toContain(s);
    });
  }

  it('slices a diff without `diff --git` headers by its ---/+++ section', () => {
    const plainRaw =
      '--- a/x.ts\n+++ b/x.ts\n@@ -1 +1,2 @@\n a\n+X\n--- a/x.ts.bak\n+++ b/x.ts.bak\n@@ -1 +1,2 @@\n a\n+XBAK';
    const out = sliceDiff(diffOf(plainRaw, ['x.ts', 'x.ts.bak']), 'x.ts');
    expect(out).toContain('+X');
    expect(out).not.toContain('+XBAK');
    expect(out.startsWith('--- a/x.ts')).toBe(true);
  });

  it('fallback synthesizes headers and hunk ranges instead of an empty diff', () => {
    const d = diffOf('garbage that is not a diff', ['src/z.ts']);
    d.files[0]!.hunks.push({
      file: 'src/z.ts', oldStart: 40, oldLines: 2, newStart: 41, newLines: 3, newLineNumbers: [41, 42, 43],
    });
    const out = sliceDiff(d, 'src/z.ts');
    expect(out).toContain('+++ b/src/z.ts');
    expect(out).toContain('@@ -1,1 +1,2 @@');
    expect(out).toContain('@@ -40,2 +41,3 @@');
  });

  it('returns the whole raw diff for a path that is not in the diff', () => {
    expect(sliceDiff(diff, 'nope.ts')).toBe(raw);
  });
});

describe('verdictFromFindings', () => {
  const f = (severity: Finding['severity']): Finding =>
    ({
      id: severity,
      severity,
      category: 'bug',
      title: 't',
      file: 'a.ts',
      start_line: 1,
      end_line: 1,
      rationale: 'r',
      confidence: 1,
    }) as Finding;

  const cases: [string, Finding[], string][] = [
    ['no findings', [], 'approve'],
    ['only a suggestion', [f('SUGGESTION')], 'comment'],
    ['warnings only', [f('WARNING'), f('SUGGESTION')], 'comment'],
    ['one critical', [f('WARNING'), f('CRITICAL')], 'request_changes'],
  ];
  for (const [name, findings, want] of cases) {
    it(`${name} → ${want}`, () => {
      expect(verdictFromFindings(findings)).toBe(want);
    });
  }
});
