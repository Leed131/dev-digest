import type { BriefFileRef } from "@devdigest/shared";

/** `src/x.ts`, `src/x.ts:12` or `src/x.ts:12-18`. */
export function formatRef(file: string, start?: number | null, end?: number | null): string {
  if (start == null) return file;
  return end != null && end !== start ? `${file}:${start}-${end}` : `${file}:${start}`;
}

export function formatFileRef(ref: BriefFileRef): string {
  return formatRef(ref.file, ref.start_line, ref.end_line);
}

const ERROR_REASONS = ["no_changed_files", "llm_timeout", "llm_invalid_output", "llm_error"] as const;
export type BriefErrorReason = (typeof ERROR_REASONS)[number] | "unknown";

/** Reason from a failed generate call (the server sends it in `error.details`). */
export function briefErrorReason(err: unknown): BriefErrorReason {
  const details = (err as { details?: { reason?: unknown } } | null)?.details;
  return ERROR_REASONS.find((r) => r === details?.reason) ?? "unknown";
}
