import type { BlastRadius } from "@devdigest/shared";
import { symbolLabel } from "../BlastSymbolTree/helpers";
import { truncate } from "../BlastGraph/helpers";
import { CALLER_H, CENTER_SPAN, COLUMNS, COL_GAP, HEADER_H, MAX_LABEL, NODE_H, NODE_W, PAD, ROW_GAP } from "./constants";

export type ColumnKind = (typeof COLUMNS)[number];

export interface FullNode {
  id: string;
  kind: ColumnKind;
  /** Main line (truncated) and its full text. */
  label: string;
  text: string;
  /** Second line for callers: `file:line` (basename). */
  sub?: string;
  /** Native tooltip: "name (kind) — file" / "name — file:line" / the label. */
  tooltip: string;
  x: number;
  y: number;
  h: number;
}

export interface FullEdge {
  id: string;
  from: string;
  to: string;
  d: string;
}

export interface FullLayout {
  nodes: FullNode[];
  edges: FullEdge[];
  /** Column header positions and counts. */
  columns: { kind: ColumnKind; x: number; count: number }[];
  width: number;
  height: number;
}

const basename = (p: string) => p.split("/").pop() ?? p;

/**
 * Pure layout for the fullscreen blast graph: four columns — changed symbols →
 * callers → endpoints → crons — with no node cap (the modal scrolls). Callers
 * link to the endpoints/crons their file registers (`BlastCaller.endpoints` /
 * `.crons`). Short columns are centred near the top under their header.
 */
export function buildFullGraph(blast: BlastRadius): FullLayout {
  type Raw = Omit<FullNode, "x" | "y" | "h">;
  const cols: Record<ColumnKind, Map<string, Raw>> = {
    symbol: new Map(),
    caller: new Map(),
    endpoint: new Map(),
    cron: new Map(),
  };
  const links: [string, string][] = [];
  const add = (kind: ColumnKind, id: string, raw: Omit<Raw, "id" | "kind">) => {
    if (!cols[kind].has(id)) cols[kind].set(id, { id, kind, ...raw });
  };
  const leaf = (kind: "endpoint" | "cron", value: string) => {
    const id = `${kind}:${value}`;
    add(kind, id, { label: truncate(value, MAX_LABEL), text: value, tooltip: value });
    return id;
  };

  for (const d of blast.downstream) {
    if (d.callers.length === 0) continue;
    const decl = blast.changed_symbols.find((c) => c.name === d.symbol);
    const sid = `symbol:${d.symbol}`;
    const name = symbolLabel(d.symbol, decl?.kind);
    add("symbol", sid, {
      label: truncate(name, MAX_LABEL),
      text: name,
      tooltip: decl ? `${d.symbol} (${decl.kind}) — ${decl.file}` : d.symbol,
    });
    for (const c of d.callers) {
      const cid = `caller:${c.file}#${c.name}`;
      add("caller", cid, {
        label: truncate(c.name, MAX_LABEL),
        text: c.name,
        sub: truncate(`${basename(c.file)}:${c.line}`, MAX_LABEL + 4),
        tooltip: `${c.name} — ${c.file}:${c.line}`,
      });
      links.push([sid, cid]);
      for (const e of c.endpoints ?? []) links.push([cid, leaf("endpoint", e)]);
      for (const k of c.crons ?? []) links.push([cid, leaf("cron", k)]);
    }
    for (const e of d.endpoints_affected) leaf("endpoint", e);
    for (const k of d.crons_affected) leaf("cron", k);
  }

  const visible = COLUMNS.filter((k) => k !== "cron" || cols.cron.size > 0);
  const colH = (k: ColumnKind) => {
    const n = cols[k].size;
    return n * (k === "caller" ? CALLER_H : NODE_H) + Math.max(n - 1, 0) * ROW_GAP;
  };
  const bodyH = Math.max(...visible.map(colH), NODE_H);
  const height = PAD * 2 + HEADER_H + bodyH;
  const width = PAD * 2 + visible.length * NODE_W + (visible.length - 1) * COL_GAP;

  const nodes: FullNode[] = [];
  const columns: FullLayout["columns"] = [];
  visible.forEach((k, ci) => {
    const x = PAD + ci * (NODE_W + COL_GAP);
    const h = k === "caller" ? CALLER_H : NODE_H;
    // Short columns are centred within the first CENTER_SPAN px so a long
    // endpoint list does not push the symbol and callers below the fold.
    const top = PAD + HEADER_H + Math.max(0, (Math.min(bodyH, CENTER_SPAN) - colH(k)) / 2);
    columns.push({ kind: k, x, count: cols[k].size });
    [...cols[k].values()].forEach((n, ri) => nodes.push({ ...n, x, y: top + ri * (h + ROW_GAP), h }));
  });

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const edges: FullEdge[] = [];
  for (const [a, b] of links) {
    const from = byId.get(a);
    const to = byId.get(b);
    const id = `${a}->${b}`;
    if (!from || !to || seen.has(id)) continue;
    seen.add(id);
    const x1 = from.x + NODE_W;
    const y1 = from.y + from.h / 2;
    const x2 = to.x;
    const y2 = to.y + to.h / 2;
    const mx = (x1 + x2) / 2;
    edges.push({ id, from: a, to: b, d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` });
  }
  return { nodes, edges, columns, width, height };
}

/**
 * The path through `nodeId`: everything upstream (towards symbols) and
 * downstream (towards endpoints/crons) of it, plus the edges between them.
 */
export function pathThrough(layout: Pick<FullLayout, "edges">, nodeId: string): { nodes: Set<string>; edges: Set<string> } {
  const nodes = new Set([nodeId]);
  const edges = new Set<string>();
  const walk = (start: string, dir: "down" | "up") => {
    const stack = [start];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      for (const e of layout.edges) {
        const [here, next] = dir === "down" ? [e.from, e.to] : [e.to, e.from];
        if (here !== cur || edges.has(e.id)) continue;
        edges.add(e.id);
        nodes.add(next);
        stack.push(next);
      }
    }
  };
  walk(nodeId, "down");
  walk(nodeId, "up");
  return { nodes, edges };
}
