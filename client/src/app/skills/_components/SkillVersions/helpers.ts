/** Pure helpers for the Versions tab. */

export type DiffLine = { kind: "same" | "add" | "del"; text: string };
/** A diff row: a line, or a fold that stands for N hidden unchanged lines. */
export type DiffRow = DiffLine | { kind: "fold"; count: number };

/**
 * Line diff of `before` → `after` (longest common subsequence). Skill bodies
 * are small (a few hundred lines at most), so O(n·m) is fine and needs no
 * dependency.
 */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const n = a.length;
  const m = b.length;
  // lcs[i][j] = LCS length of a[i..] and b[j..]
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", text: a[i]! });
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      out.push({ kind: "del", text: a[i++]! });
    } else {
      out.push({ kind: "add", text: b[j++]! });
    }
  }
  while (i < n) out.push({ kind: "del", text: a[i++]! });
  while (j < m) out.push({ kind: "add", text: b[j++]! });
  return out;
}

/** "+N −M" counts for a diff. */
export function diffStats(lines: DiffLine[]): { added: number; removed: number } {
  return {
    added: lines.filter((l) => l.kind === "add").length,
    removed: lines.filter((l) => l.kind === "del").length,
  };
}

/**
 * Hide long runs of unchanged lines, keeping `context` lines around every
 * change, so the diff shows what changed instead of the whole body.
 */
export function foldUnchanged(lines: DiffLine[], context = 2): DiffRow[] {
  const keep = lines.map((l) => l.kind !== "same");
  lines.forEach((l, i) => {
    if (l.kind === "same") return;
    for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++) keep[k] = true;
  });
  const out: DiffRow[] = [];
  let hidden = 0;
  lines.forEach((l, i) => {
    if (keep[i]) {
      if (hidden > 0) out.push({ kind: "fold", count: hidden });
      hidden = 0;
      out.push(l);
    } else hidden++;
  });
  if (hidden > 0) out.push({ kind: "fold", count: hidden });
  return out;
}
