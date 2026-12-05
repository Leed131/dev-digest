import type { BriefFileRef } from "@devdigest/shared";

/** `src/x.ts`, `src/x.ts:12` or `src/x.ts:12-18`. */
export function formatRef(file: string, start?: number | null, end?: number | null): string {
  if (start == null) return file;
  return end != null && end !== start ? `${file}:${start}-${end}` : `${file}:${start}`;
}

export function formatFileRef(ref: BriefFileRef): string {
  return formatRef(ref.file, ref.start_line, ref.end_line);
}
