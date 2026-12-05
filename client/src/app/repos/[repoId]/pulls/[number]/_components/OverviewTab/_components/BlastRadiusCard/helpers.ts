import type { BlastCaller, BlastDegradedReason, BlastRadius } from "@devdigest/shared";

export interface BlastStats {
  symbols: number;
  callers: number;
  endpoints: number;
  crons: number;
}

const uniq = (xs: string[]): string[] => [...new Set(xs)];

/** Endpoints reported by the response but not attributed to any downstream group
    (ripgrep fallback with 2+ groups), so they are never lost. */
export function unattributedEndpoints(blast: BlastRadius): string[] {
  const attributed = new Set(blast.downstream.flatMap((d) => d.endpoints_affected));
  return uniq(blast.impacted_endpoints ?? []).filter((e) => !attributed.has(e));
}

/** Stat counts computed from the structured data (never parsed from `summary`).
    Endpoints are the unique union of per-group and unattributed endpoints. */
export function blastStats(blast: BlastRadius): BlastStats {
  const endpoints = uniq([...blast.downstream.flatMap((d) => d.endpoints_affected), ...(blast.impacted_endpoints ?? [])]);
  const crons = uniq(blast.downstream.flatMap((d) => d.crons_affected));
  return {
    symbols: blast.changed_symbols.length,
    callers: blast.downstream.reduce((n, d) => n + d.callers.length, 0),
    endpoints: endpoints.length,
    crons: crons.length,
  };
}

/** Changed symbols that have no downstream group (no callers found). */
export function symbolsWithoutCallers(blast: BlastRadius): string[] {
  const withCallers = new Set(blast.downstream.map((d) => d.symbol));
  return uniq(blast.changed_symbols.map((s) => s.name)).filter((n) => !withCallers.has(n));
}

export function callerLabel(c: Pick<BlastCaller, "file" | "line">): string {
  return `${c.file}:${c.line}`;
}

/** The reasons map 1:1 to `blast.degraded.reason.<reason>` messages. */
export function degradedReason(blast: BlastRadius): BlastDegradedReason {
  return blast.reason ?? "no_data";
}
