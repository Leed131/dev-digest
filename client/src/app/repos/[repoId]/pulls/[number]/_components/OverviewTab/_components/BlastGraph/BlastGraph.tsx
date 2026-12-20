/* BlastGraph — hand-rolled SVG of the blast radius: changed symbol → callers
   (enclosing functions) → endpoints, with caller → endpoint edges from the
   per-caller `endpoints` the server fills. No chart dependency. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { BlastRadius } from "@devdigest/shared";
import { NODE_H, NODE_W } from "./constants";
import { buildGraph, type GraphNode } from "./helpers";
import { s } from "./styles";

interface BlastGraphProps {
  blast: BlastRadius;
}

function nodeStyle(kind: GraphNode["kind"]) {
  if (kind === "more") return s.nodeMore;
  return kind === "caller" ? s.nodeNeutral : s.nodeAccent;
}

export function BlastGraph({ blast }: BlastGraphProps) {
  const t = useTranslations("blast");
  const graph = React.useMemo(() => buildGraph(blast), [blast]);

  if (graph.nodes.length === 0) {
    return (
      <p style={s.empty} data-testid="blast-graph">
        {t("graph.empty")}
      </p>
    );
  }

  return (
    <div style={s.wrap} data-testid="blast-graph">
      <svg
        role="img"
        aria-label={t("graph.ariaLabel")}
        viewBox={`0 0 ${graph.width} ${graph.height}`}
        style={s.svg}
      >
        {graph.edges.map((e) => (
          <path key={e.id} d={e.d} style={s.edge} />
        ))}
        {graph.nodes.map((n) => (
          <g key={n.id}>
            <title>{n.kind === "more" ? t("graph.more", { count: n.hidden ?? 0 }) : n.text}</title>
            <rect x={n.x} y={n.y} width={NODE_W} height={NODE_H} rx={6} style={nodeStyle(n.kind)} />
            <text
              className="mono"
              x={n.x + NODE_W / 2}
              y={n.y + NODE_H / 2}
              textAnchor="middle"
              dominantBaseline="central"
              style={n.kind === "more" ? s.textMuted : s.text}
            >
              {n.kind === "more" ? t("graph.more", { count: n.hidden ?? 0 }) : n.label}
            </text>
          </g>
        ))}
      </svg>
      <div style={s.legend}>
        <span style={s.legendItem}>
          <span style={s.dot("var(--accent)")} />
          {t("graph.legend.symbol")}
        </span>
        <span style={s.legendItem}>
          <span style={s.dot("var(--border-strong)")} />
          {t("graph.legend.callers")}
        </span>
        <span style={s.legendItem}>
          <span style={s.dot("var(--accent)")} />
          {t("graph.legend.endpoints")}
        </span>
      </div>
    </div>
  );
}
