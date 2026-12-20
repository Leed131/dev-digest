import type { BlastRadius } from "@devdigest/shared";
import { symbolLabel } from "../BlastSymbolTree/helpers";
import { COL_GAP, MAX_LABEL, MAX_NODES, NODE_H, NODE_W, PAD, ROW_GAP } from "./constants";

export type NodeKind = "symbol" | "caller" | "endpoint" | "more";

export interface GraphNode {
  id: string;
  kind: NodeKind;
  /** Full text (tooltip); `label` is the possibly truncated text drawn. */
  text: string;
  label: string;
  /** Only for "more" nodes: how many entries are hidden. */
  hidden?: number;
  x: number;
  y: number;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  /** SVG path (cubic bezier) from the right edge of `from` to the left edge of `to`. */
  d: string;
}

export interface GraphLayout {
  nodes: GraphNode[];
  edges: GraphEdge[];
  width: number;
  height: number;
}

export function truncate(text: string, max = MAX_LABEL): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

interface RawNode {
  id: string;
  kind: NodeKind;
  text: string;
  hidden?: number;
}

/** Keep `max` entries; append a "+N more" node for the rest. */
function cap(col: Exclude<NodeKind, "more">, items: { id: string; text: string }[], max: number): RawNode[] {
  const shown: RawNode[] = items.slice(0, max).map((i) => ({ ...i, kind: col }));
  const hidden = items.length - shown.length;
  if (hidden > 0) shown.push({ id: `${col}:more`, kind: "more", text: "", hidden });
  return shown;
}

/**
 * Pure layout for the blast graph: changed symbols → callers (enclosing
 * function names) → endpoints, three left-to-right columns. Callers link to the
 * endpoints their file registers (`BlastCaller.endpoints`). Each column is
 * capped at `MAX_NODES` and centred vertically.
 */
export function buildGraph(blast: BlastRadius, max = MAX_NODES): GraphLayout {
  const symbols: { id: string; text: string }[] = [];
  const callers = new Map<string, { id: string; text: string }>();
  const endpoints = new Map<string, { id: string; text: string }>();
  const links: { from: string; to: string }[] = [];

  for (const d of blast.downstream) {
    if (d.callers.length === 0) continue;
    const sid = `symbol:${d.symbol}`;
    const kind = blast.changed_symbols.find((c) => c.name === d.symbol)?.kind;
    symbols.push({ id: sid, text: symbolLabel(d.symbol, kind) });
    for (const c of d.callers) {
      const cid = `caller:${c.file}#${c.name}`;
      callers.set(cid, { id: cid, text: c.name });
      links.push({ from: sid, to: cid });
      for (const e of c.endpoints ?? []) {
        endpoints.set(`endpoint:${e}`, { id: `endpoint:${e}`, text: e });
        links.push({ from: cid, to: `endpoint:${e}` });
      }
    }
    for (const e of d.endpoints_affected) endpoints.set(`endpoint:${e}`, { id: `endpoint:${e}`, text: e });
  }

  const cols: RawNode[][] = [
    cap("symbol", symbols, max),
    cap("caller", [...callers.values()], max),
    cap("endpoint", [...endpoints.values()], max),
  ];
  const tallest = Math.max(...cols.map((c) => c.length));
  const height = PAD * 2 + Math.max(tallest, 1) * NODE_H + Math.max(tallest - 1, 0) * ROW_GAP;
  const width = PAD * 2 + NODE_W * 3 + COL_GAP * 2;

  const nodes: GraphNode[] = [];
  cols.forEach((col, ci) => {
    const colH = col.length * NODE_H + Math.max(col.length - 1, 0) * ROW_GAP;
    const top = (height - colH) / 2;
    col.forEach((n, ri) => {
      nodes.push({
        id: n.id,
        kind: n.kind,
        text: n.text,
        label: truncate(n.text),
        ...(n.hidden !== undefined ? { hidden: n.hidden } : {}),
        x: PAD + ci * (NODE_W + COL_GAP),
        y: top + ri * (NODE_H + ROW_GAP),
      });
    });
  });

  // A hidden caller is represented by the caller "more" node so no edge dangles
  // from the symbol; edges to hidden endpoints are dropped.
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const moreCaller = byId.get("caller:more");
  const seen = new Set<string>();
  const edges: GraphEdge[] = [];
  for (const l of links) {
    const from = byId.get(l.from);
    const to = byId.get(l.to) ?? (l.to.startsWith("caller:") ? moreCaller : undefined);
    if (!from || !to) continue;
    const id = `${from.id}->${to.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const x1 = from.x + NODE_W;
    const y1 = from.y + NODE_H / 2;
    const x2 = to.x;
    const y2 = to.y + NODE_H / 2;
    const mx = (x1 + x2) / 2;
    edges.push({ id, from: from.id, to: to.id, d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` });
  }
  return { nodes, edges, width, height };
}
