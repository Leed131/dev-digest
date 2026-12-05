/* BlastGraphFullscreen — the blast radius graph in a near-fullscreen modal:
   four columns (changed symbols → callers → endpoints → crons) with counted,
   coloured headers. Hovering or focusing a node highlights its whole path
   (upstream symbols, downstream endpoints/crons) and dims the rest; a click
   pins the highlight. Native tooltips show "name (kind) — file". Esc closes. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@devdigest/ui";
import type { BlastRadius } from "@devdigest/shared";
import { COLUMNS, DIM_OPACITY, HEADER_H, NODE_W, PAD } from "./constants";
import { buildFullGraph, pathThrough, type FullNode } from "./helpers";
import { COLUMN_COLOR, s } from "./styles";

/** Horizontal room the Modal keeps around the dialog (its 28px padding × 2). */
const MODAL_GUTTER = 56;
const FALLBACK_WIDTH = 1200;

/** The Modal takes a pixel width, so follow the viewport to fill the screen. */
function useViewportWidth(): number {
  const read = () => (typeof window === "undefined" ? FALLBACK_WIDTH : window.innerWidth - MODAL_GUTTER);
  const [w, setW] = React.useState(read);
  React.useEffect(() => {
    const onResize = () => setW(read());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return w;
}

interface BlastGraphFullscreenProps {
  blast: BlastRadius;
  onClose: () => void;
}

export function BlastGraphFullscreen({ blast, onClose }: BlastGraphFullscreenProps) {
  const t = useTranslations("blast");
  const width = useViewportWidth();
  const layout = React.useMemo(() => buildFullGraph(blast), [blast]);
  const [hovered, setHovered] = React.useState<string | null>(null);
  const [pinned, setPinned] = React.useState<string | null>(null);
  const focus = hovered ?? pinned;
  const path = React.useMemo(() => (focus ? pathThrough(layout, focus) : null), [layout, focus]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const togglePin = (id: string) => setPinned((p) => (p === id ? null : id));
  const onNodeKey = (e: React.KeyboardEvent, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      togglePin(id);
    }
  };

  function renderNode(n: FullNode) {
    const inPath = path ? path.nodes.has(n.id) : false;
    const dim = path && !inPath ? DIM_OPACITY : null;
    const textX = n.x + 14;
    return (
      <g
        key={n.id}
        role="button"
        tabIndex={0}
        aria-pressed={pinned === n.id}
        aria-label={n.tooltip}
        data-testid={`blast-fs-node-${n.kind}`}
        data-dimmed={dim !== null ? "true" : "false"}
        style={s.node(dim)}
        onMouseEnter={() => setHovered(n.id)}
        onMouseLeave={() => setHovered(null)}
        onFocus={() => setHovered(n.id)}
        onBlur={() => setHovered(null)}
        onClick={() => togglePin(n.id)}
        onKeyDown={(e) => onNodeKey(e, n.id)}
      >
        <title>{n.tooltip}</title>
        <rect x={n.x} y={n.y} width={NODE_W} height={n.h} rx={6} style={s.rect(n.kind, inPath)} />
        {n.sub ? (
          <>
            <text className="mono" x={textX} y={n.y + 18} style={s.label}>
              {n.label}
            </text>
            <text className="mono" x={textX} y={n.y + 34} style={s.sub}>
              {n.sub}
            </text>
          </>
        ) : (
          <text className="mono" x={textX} y={n.y + n.h / 2} dominantBaseline="central" style={s.label}>
            {n.label}
          </text>
        )}
      </g>
    );
  }

  return (
    <Modal width={width} title={t("graph.fullscreenTitle")} subtitle={blast.summary || undefined} onClose={onClose}>
      <div style={s.body} data-testid="blast-graph-fullscreen">
        {layout.nodes.length === 0 ? (
          <p style={s.empty}>{t("graph.empty")}</p>
        ) : (
          <>
            <p style={s.hint}>{t("graph.hint")}</p>
            <div style={s.scroll}>
              <svg
                role="img"
                aria-label={t("graph.ariaLabel")}
                width={layout.width}
                height={layout.height}
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                style={s.svg}
                onClick={(e) => {
                  if (e.target === e.currentTarget) setPinned(null);
                }}
              >
                {layout.columns.map((c) => (
                  <text key={c.kind} x={c.x} y={PAD + HEADER_H / 2} dominantBaseline="central" style={s.header(c.kind)}>
                    {t(`graph.columns.${c.kind}`, { count: c.count }).toUpperCase()}
                  </text>
                ))}
                {layout.edges.map((e) => {
                  const active = path ? path.edges.has(e.id) : false;
                  return <path key={e.id} d={e.d} style={s.edge(active, path !== null && !active)} />;
                })}
                {layout.nodes.map(renderNode)}
              </svg>
            </div>
          </>
        )}
        <div style={s.legend} data-testid="blast-fs-legend">
          {COLUMNS.map((k) => (
            <span key={k} style={s.legendItem}>
              <span style={s.swatch(COLUMN_COLOR[k])} />
              {t(`graph.legendFull.${k}`)}
            </span>
          ))}
        </div>
      </div>
    </Modal>
  );
}
