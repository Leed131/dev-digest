/* StatsTab — one agent's metrics for a period. Same period, same server
   aggregation and same formatting as the Agent Performance dashboard. */
"use client";

import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, BarRow, EmptyState, ErrorState, MetricCard, SectionLabel, Skeleton, Sparkline } from "@devdigest/ui";
import type { AgentStats } from "@devdigest/shared";
import { AcceptRateNote } from "@/components/accept-rate";
import { PeriodPicker } from "@/components/period-picker";
import { formatDuration, formatPercent, formatUsd, NO_VALUE, toPercent, usdDigits } from "@/lib/format-metrics";
import { useAgentStats } from "@/lib/hooks/performance";
import { usePeriodParam } from "@/lib/hooks/usePeriodParam";
import { s } from "./styles";

const OUTCOMES = [
  { key: "accepted", color: "var(--ok)" },
  { key: "dismissed", color: "var(--crit)" },
  { key: "pending", color: "var(--text-muted)" },
] as const;

const SEVERITIES = [
  { key: "CRITICAL", color: "var(--crit)" },
  { key: "WARNING", color: "var(--warn)" },
  { key: "SUGGESTION", color: "var(--sugg)" },
] as const;

export function StatsTab({ agentId }: { agentId: string }) {
  const t = useTranslations("runs.stats");
  const [period, setPeriod] = usePeriodParam();
  const { data, isError, refetch } = useAgentStats(agentId, period);

  return (
    <div style={s.root}>
      <div style={s.pickerRow}>
        <PeriodPicker value={period} onChange={setPeriod} />
      </div>
      {isError ? (
        <ErrorState title={t("loadErrorTitle")} body={t("loadErrorBody")} onRetry={() => refetch()} />
      ) : !data ? (
        <div role="status" aria-label={t("loading")} style={{ display: "grid", gap: 14 }}>
          <Skeleton height={90} />
          <Skeleton height={160} />
        </div>
      ) : data.runs === 0 ? (
        <EmptyState icon="BarChart" title={t("empty.title")} body={t("empty.body")} />
      ) : (
        <StatsBody stats={data} />
      )}
    </div>
  );
}

function StatsBody({ stats }: { stats: AgentStats }) {
  const t = useTranslations("runs.stats");
  const tc = useTranslations("agentPerformance.cost");
  const td = useTranslations("agentPerformance.detail");
  const format = useFormatter();
  const trend = stats.trend.map((p) => p.value);
  const maxSeverity = Math.max(1, ...Object.values(stats.findings_by_severity));
  const maxModelCost = Math.max(...stats.cost_by_model.map((m) => m.value), Number.EPSILON);

  return (
    <>
      <div style={s.cards}>
        <MetricCard
          label={t("metric.acceptRate")}
          value={
            <>
              {formatPercent(stats.accept_rate)}{" "}
              <AcceptRateNote accepted={stats.accepted} decisions={stats.decisions} minDecisions={stats.min_decisions} />
            </>
          }
        />
        <MetricCard label={t("metric.runs")} value={stats.runs} />
        <MetricCard
          label={t("metric.avgFindingsPerRun")}
          value={stats.avg_findings_per_run === null ? NO_VALUE : stats.avg_findings_per_run.toFixed(1)}
        />
        <MetricCard
          label={t("metric.lastRun")}
          value={
            <span style={{ fontSize: 20 }}>
              {stats.last_run_at
                ? format.relativeTime(new Date(stats.last_run_at), { now: new Date(), style: "narrow" })
                : NO_VALUE}
            </span>
          }
        />
      </div>

      <section>
        <SectionLabel icon="ListChecks" right={<Badge>{t("findingsCount", { count: stats.findings_total })}</Badge>}>
          {t("findingOutcomes")}
        </SectionLabel>
        <div style={s.outcomes}>
          {OUTCOMES.map((o) => (
            <span key={o.key} style={s.outcome}>
              <span style={{ ...s.dot, background: o.color }} />
              {t(`outcome.${o.key}`)}
              <span className="tnum" style={s.strong}>
                {stats[o.key]}
              </span>
              {stats.findings_total > 0 && (
                <span style={s.muted}>{t("sharePct", { pct: toPercent(stats[o.key] / stats.findings_total) })}</span>
              )}
            </span>
          ))}
        </div>
        {stats.findings_without_details > 0 && (
          <p style={s.note}>{td("withoutDetails", { count: stats.findings_without_details })}</p>
        )}
      </section>

      <section>
        <SectionLabel icon="AlertOctagon">{t("findingsBySeverity")}</SectionLabel>
        {SEVERITIES.map(({ key, color }) => (
          <BarRow
            key={key}
            label={key}
            value={stats.findings_by_severity[key]}
            max={maxSeverity}
            color={color}
            suffix={String(stats.findings_by_severity[key])}
          />
        ))}
        {trend.length > 1 && (
          <div style={{ ...s.trend, marginTop: 14 }}>
            {t("findingsTrend")}
            <Sparkline data={trend} w={160} />
          </div>
        )}
      </section>

      <section>
        <SectionLabel icon="Gauge" right={<Badge>{tc("estimate")}</Badge>}>
          {t("costAndLatency")}
        </SectionLabel>
        <div style={{ ...s.cards, marginBottom: 14 }}>
          <MetricCard label={t("metric.totalCost")} value={formatUsd(stats.total_cost_usd)} />
          <MetricCard label={t("metric.avgCostPerRun")} value={formatUsd(stats.avg_cost_usd)} />
          <MetricCard label={t("metric.avgDuration")} value={formatDuration(stats.avg_latency_ms)} />
        </div>
        {stats.cost_by_model.map((m) => (
          <BarRow
            key={m.key ?? ""}
            label={m.key ?? tc("unknownModel")}
            value={m.value}
            max={maxModelCost}
            suffix={formatUsd(m.value, usdDigits(stats.total_cost_usd))}
          />
        ))}
        <p style={s.note}>
          {stats.runs_without_cost > 0 && `${tc("missing", { count: stats.runs_without_cost })} `}
          {tc("source")} {tc("billing")}
        </p>
      </section>
    </>
  );
}
