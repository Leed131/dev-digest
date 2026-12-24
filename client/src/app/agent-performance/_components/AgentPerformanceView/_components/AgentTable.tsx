"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import type { AgentPerfRow } from "@devdigest/shared";
import { AcceptRateNote } from "@/components/accept-rate";
import { acceptRateColor, formatDuration, formatPercent, formatUsd, NO_VALUE, toPercent } from "@/lib/format-metrics";
import { withPeriod, type Period } from "@/lib/period";
import { nextSort, sortRows, type AgentLook, type Sort, type SortKey } from "../helpers";
import { agentIcon, s } from "../styles";
import { RowDetail } from "./RowDetail";
import { usePeriodShort } from "./usePeriodShort";

const COLUMNS: SortKey[] = ["agent", "runs", "avgCost", "avgDuration", "accept", "lastRun"];

/** Stats tab of the agent, opened on the dashboard's period. */
function statsHref(agentId: string, period: Period): string {
  return `/agents/${agentId}?${withPeriod(new URLSearchParams({ tab: "stats" }), period).toString()}`;
}

/** Sorting and expanding work on the loaded rows only: no request is sent. */
export function AgentTable({
  rows,
  minDecisions,
  period,
  looks,
}: {
  rows: AgentPerfRow[];
  minDecisions: number;
  period: Period;
  looks: Map<string | null, AgentLook>;
}) {
  const t = useTranslations("agentPerformance.table");
  const short = usePeriodShort(period);
  const [sort, setSort] = useState<Sort>({ key: "accept", desc: true });
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <>
      <div style={s.tableWrap}>
        <table style={s.table}>
          <caption style={s.caption}>{t("caption")}</caption>
          <thead>
            <tr>
              {COLUMNS.map((key) => {
                const active = sort.key === key;
                const Arrow = sort.desc ? Icon.ArrowDown : Icon.ArrowUp;
                return (
                  <th key={key} scope="col" style={s.th} aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}>
                    <button type="button" style={s.sortButton} onClick={() => setSort(nextSort(sort, key))}>
                      {t(key, { period: short })}
                      {active && <Arrow size={12} aria-hidden />}
                    </button>
                  </th>
                );
              })}
              <th scope="col" style={s.th}>
                <span style={s.caption}>{t("actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sortRows(rows, sort, minDecisions).map((row) => {
              const key = row.agent_id ?? "deleted";
              return (
                <AgentRow
                  key={key}
                  row={row}
                  look={looks.get(row.agent_id)!}
                  minDecisions={minDecisions}
                  period={period}
                  open={expanded.has(key)}
                  onToggle={() => toggle(key)}
                />
              );
            })}
          </tbody>
        </table>
      </div>
      <p style={s.tableNote}>{t("sampleNote", { min: minDecisions })}</p>
    </>
  );
}

function AgentRow({
  row,
  look,
  minDecisions,
  period,
  open,
  onToggle,
}: {
  row: AgentPerfRow;
  look: AgentLook;
  minDecisions: number;
  period: Period;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("agentPerformance.table");
  const format = useFormatter();
  const I = Icon[look.icon];
  const Chevron = open ? Icon.ChevronDown : Icon.ChevronRight;
  const name = row.agent_id === null ? t("deletedAgents") : row.agent_name;
  const idle = row.runs === 0;

  return (
    <>
      <tr style={s.row}>
        <td style={s.td}>
          <div style={s.agentCell}>
            <button
              type="button"
              style={{ ...s.expand, visibility: idle ? "hidden" : undefined }}
              aria-expanded={open}
              aria-label={t(open ? "collapse" : "expand", { name })}
              onClick={onToggle}
            >
              <Chevron size={14} />
            </button>
            <span style={agentIcon(look.color)}>
              <I size={16} />
            </span>
            <span style={s.agentName}>{name}</span>
          </div>
        </td>
        {idle ? (
          <td style={{ ...s.td, ...s.muted }} colSpan={5}>
            {t("noRuns")}
          </td>
        ) : (
          <>
            <td className="tnum" style={s.td}>
              {row.runs}
            </td>
            <td className="mono tnum" style={s.td}>
              {formatUsd(row.avg_cost_usd)}
            </td>
            <td className="tnum" style={s.td}>
              {formatDuration(row.avg_latency_ms)}
            </td>
            <td className="tnum" style={s.td}>
              <span style={{ ...s.accept, color: acceptRateColor(row.accept_rate, row.decisions, minDecisions) }}>
                {formatPercent(row.accept_rate)}
                <AcceptTrend row={row} />
              </span>
              <AcceptRateNote accepted={row.accepted} decisions={row.decisions} minDecisions={minDecisions} />
            </td>
            <td style={{ ...s.td, ...s.muted }}>
              {row.last_run_at
                ? format.relativeTime(new Date(row.last_run_at), { now: new Date(), style: "narrow" })
                : NO_VALUE}
            </td>
          </>
        )}
        <td style={s.td}>
          {row.agent_id !== null && (
            <Link className="mono" href={statsHref(row.agent_id, period)} style={s.view} aria-label={t("viewLabel", { name })}>
              {t("view")}
            </Link>
          )}
        </td>
      </tr>
      {open && !idle && (
        <tr>
          <td colSpan={7} style={{ padding: 0 }}>
            <RowDetail row={row} />
          </td>
        </tr>
      )}
    </>
  );
}

/** Arrow against the preceding period; hidden when either sample is too small or nothing changed. */
function AcceptTrend({ row }: { row: AgentPerfRow }) {
  const t = useTranslations("agentPerformance.table");
  if (row.accept_rate === null || row.prev_accept_rate === null) return null;
  const diff = toPercent(row.accept_rate) - toPercent(row.prev_accept_rate);
  if (diff === 0) return null;
  const Arrow = diff > 0 ? Icon.ArrowUp : Icon.ArrowDown;
  const label = t(diff > 0 ? "acceptUp" : "acceptDown", { rate: formatPercent(row.prev_accept_rate) });
  return (
    <span role="img" aria-label={label} title={label} style={{ display: "inline-flex", color: diff > 0 ? "var(--ok)" : "var(--crit)" }}>
      <Arrow size={13} />
    </span>
  );
}
