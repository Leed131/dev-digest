import type { BlastRadius, BlastCaller, DownstreamImpact } from '@devdigest/shared';
import type { BlastResult, BlastCallerRow } from '../repo-intel/types.js';

export interface BlastLimits {
  maxCallersPerSymbol: number;
}

const uniqSorted = (xs: Iterable<string>): string[] => [...new Set(xs)].sort();

/** rank desc, then file asc, then line asc. */
function byRank(a: BlastCallerRow, b: BlastCallerRow): number {
  return b.rank - a.rank || a.file.localeCompare(b.file) || a.line - b.line;
}

export function buildSummary(
  counts: { symbols: number; callers: number; files: number; endpoints: number; crons: number },
  degraded: boolean,
  reason?: string,
): string {
  const base =
    `${counts.symbols} changed symbol(s), ${counts.callers} caller(s) in ${counts.files} file(s), ` +
    `${counts.endpoints} endpoint(s), ${counts.crons} cron(s)`;
  return degraded ? `${base} (degraded: ${reason ?? 'unknown'})` : base;
}

/**
 * Pure mapper: repo-intel `BlastResult` → API `BlastRadius`.
 *
 * - Callers are grouped by `viaSymbol` NAME. Two changed symbols with the same
 *   name in different files share one group (the facade only reports the name).
 * - Callers located in a declaration file of that name are dropped.
 * - Callers are de-duplicated on file|symbol|line, sorted by rank and capped to
 *   `maxCallersPerSymbol` per group. NOTE: on the persistent path the facade
 *   already caps callers at the same number GLOBALLY (not per symbol), so a
 *   group can hold fewer callers than the limit.
 * - Endpoints/crons come from `factsByFile` of each group's caller files. On
 *   the ripgrep fallback (no `factsByFile`) the flat endpoint list can only be
 *   attributed when exactly one group has callers; otherwise it is exposed in
 *   `impacted_endpoints` only. Crons are unknown on that path.
 * - `changed_symbols` keeps every symbol; `downstream` only those with callers.
 */
export function toBlastRadius(result: BlastResult, limits: BlastLimits): BlastRadius {
  const declFilesByName = new Map<string, Set<string>>();
  for (const s of result.changedSymbols) {
    const set = declFilesByName.get(s.name) ?? new Set<string>();
    set.add(s.file);
    declFilesByName.set(s.name, set);
  }

  const grouped = new Map<string, BlastCallerRow[]>();
  const seen = new Set<string>();
  for (const c of result.callers) {
    if (declFilesByName.get(c.viaSymbol)?.has(c.file)) continue;
    const key = `${c.viaSymbol}|${c.file}|${c.symbol}|${c.line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = grouped.get(c.viaSymbol) ?? [];
    list.push(c);
    grouped.set(c.viaSymbol, list);
  }

  const groups = [...grouped.entries()].map(([symbol, rows]) => {
    const sorted = rows.sort(byRank).slice(0, limits.maxCallersPerSymbol);
    return { symbol, rows: sorted, topRank: sorted[0]?.rank ?? 0 };
  });
  groups.sort((a, b) => b.topRank - a.topRank || b.rows.length - a.rows.length || a.symbol.localeCompare(b.symbol));

  const facts = result.factsByFile;
  const attributeFlat = !facts && groups.length === 1;

  const downstream: DownstreamImpact[] = groups.map((g) => {
    // Per-caller endpoints/crons (from the caller file's facts) let the graph
    // views draw caller → endpoint/cron edges; omitted when the file has none.
    const callers: BlastCaller[] = g.rows.map((r) => {
      const eps = facts ? uniqSorted(facts[r.file]?.endpoints ?? []) : [];
      const crs = facts ? uniqSorted(facts[r.file]?.crons ?? []) : [];
      return {
        name: r.symbol,
        file: r.file,
        line: r.line,
        ...(eps.length > 0 ? { endpoints: eps } : {}),
        ...(crs.length > 0 ? { crons: crs } : {}),
      };
    });
    let endpoints: string[] = [];
    let crons: string[] = [];
    if (facts) {
      const files = new Set(g.rows.map((r) => r.file));
      endpoints = uniqSorted([...files].flatMap((f) => facts[f]?.endpoints ?? []));
      crons = uniqSorted([...files].flatMap((f) => facts[f]?.crons ?? []));
    } else if (attributeFlat) {
      endpoints = uniqSorted(result.impactedEndpoints);
    }
    return { symbol: g.symbol, callers, endpoints_affected: endpoints, crons_affected: crons };
  });

  const impactedEndpoints = uniqSorted([...result.impactedEndpoints, ...downstream.flatMap((d) => d.endpoints_affected)]);
  const crons = uniqSorted(downstream.flatMap((d) => d.crons_affected));
  const callerCount = downstream.reduce((n, d) => n + d.callers.length, 0);
  const callerFiles = new Set(downstream.flatMap((d) => d.callers.map((c) => c.file)));
  const degraded = result.degraded === true;

  return {
    changed_symbols: result.changedSymbols.map((s) => ({ name: s.name, file: s.file, kind: s.kind })),
    downstream,
    summary: buildSummary(
      {
        symbols: result.changedSymbols.length,
        callers: callerCount,
        files: callerFiles.size,
        endpoints: impactedEndpoints.length,
        crons: crons.length,
      },
      degraded,
      result.reason,
    ),
    degraded,
    ...(result.reason ? { reason: result.reason } : {}),
    impacted_endpoints: impactedEndpoints,
    limits: { max_callers_per_symbol: limits.maxCallersPerSymbol },
  };
}

/** Empty degraded result used when the repo-intel facade throws. */
export function failedBlastResult(): BlastResult {
  return { changedSymbols: [], callers: [], impactedEndpoints: [], degraded: true, reason: 'index_failed' };
}
