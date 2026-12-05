import type { ContextDoc, ContextDocType } from "@devdigest/shared";

export interface ContextRow {
  path: string;
  name: string;
  folder: string;
  type: ContextDocType;
  tokens: number;
  usedBy: number;
  attached: boolean;
  /** Attached, but no longer in the repository listing (deleted or renamed). */
  missing: boolean;
}

const fromPath = (path: string) => {
  const i = path.lastIndexOf("/");
  return { name: path.slice(i + 1), folder: i < 0 ? "" : path.slice(0, i) };
};

/** Attached documents first (in the saved order), then the rest in listing order. */
export function buildRows(docs: ContextDoc[], paths: string[]): ContextRow[] {
  const byPath = new Map(docs.map((d) => [d.path, d]));
  const attached: ContextRow[] = paths.map((path) => {
    const d = byPath.get(path);
    return d
      ? { path, name: d.name, folder: d.folder, type: d.type, tokens: d.tokens, usedBy: d.used_by, attached: true, missing: false }
      : { path, ...fromPath(path), type: "other", tokens: 0, usedBy: 0, attached: true, missing: true };
  });
  const taken = new Set(paths);
  const rest: ContextRow[] = docs
    .filter((d) => !taken.has(d.path))
    .map((d) => ({
      path: d.path,
      name: d.name,
      folder: d.folder,
      type: d.type,
      tokens: d.tokens,
      usedBy: d.used_by,
      attached: false,
      missing: false,
    }));
  return [...attached, ...rest];
}

export function moveRow<T>(rows: T[], from: number, to: number): T[] {
  if (from === to || to < 0 || to >= rows.length) return rows;
  const next = rows.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

export const attachedPaths = (rows: ContextRow[]) => rows.filter((r) => r.attached).map((r) => r.path);

export const totalTokens = (rows: ContextRow[]) => rows.reduce((n, r) => (r.attached ? n + r.tokens : n), 0);

/** Case-insensitive substring match on the full path (AC-4). */
export const matchesFilter = (row: ContextRow, needle: string) =>
  !needle || row.path.toLowerCase().includes(needle);
