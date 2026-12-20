/* ColumnsView — one AgentColumnCard per agent, side by side. More than
   COLUMNS_SCROLL_AFTER columns → horizontal scroll with MIN_COL_PX columns
   instead of shrinking them. */
"use client";

import React from "react";
import type { AgentColumn } from "@devdigest/shared";
import { COLUMNS_SCROLL_AFTER, MIN_COL_PX } from "../constants";
import { s } from "../styles";
import { AgentColumnCard } from "./AgentColumnCard";

export function ColumnsView({
  columns,
  startedAt,
  onViewTrace,
  onTerminal,
}: {
  columns: AgentColumn[];
  startedAt: string;
  onViewTrace: (runId: string) => void;
  onTerminal: () => void;
}) {
  const scroll = columns.length > COLUMNS_SCROLL_AFTER;
  const grid: React.CSSProperties = {
    ...s.columnsGrid,
    gridTemplateColumns: scroll
      ? `repeat(${columns.length}, minmax(${MIN_COL_PX}px, 1fr))`
      : `repeat(${Math.max(columns.length, 1)}, minmax(0, 1fr))`,
  };
  return (
    <div style={scroll ? s.columnsScroll : undefined} data-testid="columns-view">
      <div style={grid}>
        {columns.map((c) => (
          <AgentColumnCard
            key={c.run_id}
            column={c}
            startedAt={startedAt}
            onViewTrace={() => onViewTrace(c.run_id)}
            onTerminal={onTerminal}
          />
        ))}
      </div>
    </div>
  );
}
