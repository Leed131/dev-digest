/* AgentColumnCard — one agent's column in Columns mode: name, text status,
   duration · cost, score, findings (or failure reason), "View trace". While the
   run is running it subscribes to that run's SSE stream and asks the page to
   refetch as soon as the stream ends (terminal state). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Card, Icon, SEV } from "@devdigest/ui";
import type { AgentColumn } from "@devdigest/shared";
import { useRunEvents } from "@/lib/hooks/reviews";
import { columnStatusKey, elapsedSeconds, formatCost, toSeconds, type ColumnStatusKey } from "../helpers";
import { s } from "../styles";

const STATUS_COLOR: Record<ColumnStatusKey, string> = {
  queued: "var(--text-muted)",
  running: "var(--accent)",
  done: "var(--ok)",
  failed: "var(--crit)",
  cancelled: "var(--text-muted)",
};

/** Re-render every second while `active` (for "Running {n}s"). */
function useNow(active: boolean): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function AgentColumnCard({
  column,
  startedAt,
  onViewTrace,
  onTerminal,
}: {
  column: AgentColumn;
  /** When the multi-agent run started (all its agent runs start together). */
  startedAt: string;
  onViewTrace: () => void;
  /** The column's live stream ended → refetch the multi-agent run. */
  onTerminal: () => void;
}) {
  const t = useTranslations("multiAgent");
  const isRunning = column.status === "running";
  const { events, running: streaming } = useRunEvents(isRunning ? [column.run_id] : []);

  // Stream closed (terminal event or drop) → refetch now; 5 s polling covers drops.
  const wasStreaming = React.useRef(false);
  React.useEffect(() => {
    if (wasStreaming.current && !streaming) onTerminal();
    wasStreaming.current = streaming;
  }, [streaming, onTerminal]);

  const status = columnStatusKey(column, events.length);
  const now = useNow(status === "running");
  const statusText =
    status === "running" ? t("status.running", { seconds: elapsedSeconds(startedAt, now) }) : t(`status.${status}`);

  return (
    <Card style={s.column}>
      <div style={s.colHead}>
        <span style={s.colName} title={column.agent_name}>
          {column.agent_name}
        </span>
        <span style={{ ...s.status, color: STATUS_COLOR[status] }}>{statusText}</span>
        {column.duration_ms != null && (
          <span style={s.muted}>
            {t("column.durationCost", {
              seconds: toSeconds(column.duration_ms),
              cost: column.cost_usd != null ? `$${formatCost(column.cost_usd)}` : t("results.costUnknown"),
            })}
          </span>
        )}
        {column.status === "done" && column.score != null && (
          <span style={s.muted}>{t("column.score", { score: column.score })}</span>
        )}
      </div>

      {column.status === "failed" ? (
        <div>
          <span style={s.label}>{t("column.failedReason")}</span>
          <div style={s.error}>{column.error ?? t("column.unknownError")}</div>
        </div>
      ) : isRunning ? (
        <span style={s.muted}>{t("column.waiting")}</span>
      ) : column.findings.length === 0 ? (
        <span style={s.muted}>{t("column.noFindings")}</span>
      ) : (
        <ul style={s.findingList}>
          {column.findings.map((f) => {
            const meta = SEV[f.severity];
            const SevIcon = Icon[meta.icon];
            return (
              <li key={f.id} style={s.findingItem}>
                <span title={meta.label} style={{ display: "inline-flex", flexShrink: 0, marginTop: 2 }}>
                  <SevIcon size={13} style={{ color: meta.c }} />
                </span>
                <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <span style={s.findingTitle}>{f.title}</span>
                  <span style={s.mono}>
                    {f.file}:{f.start_line}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <div style={s.colFoot}>
        <Button size="sm" kind="ghost" icon="Activity" onClick={onViewTrace}>
          {t("column.viewTrace")}
        </Button>
        <span style={s.muted}>{t("column.findings", { count: column.findings.length })}</span>
      </div>
    </Card>
  );
}
