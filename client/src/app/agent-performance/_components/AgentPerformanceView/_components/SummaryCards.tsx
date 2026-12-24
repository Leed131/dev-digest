import React from "react";
import { useTranslations } from "next-intl";
import { Badge, CircularScore, Icon, Sparkline } from "@devdigest/ui";
import type { AgentPerf } from "@devdigest/shared";
import { SmallSampleBadge } from "@/components/accept-rate";
import { formatPercent, formatUsd, formatUsdDelta, NO_VALUE, toPercent, usdDigits } from "@/lib/format-metrics";
import type { Period } from "@/lib/period";
import type { AgentLook } from "../helpers";
import { agentIcon, s } from "../styles";
import { usePeriodShort } from "./usePeriodShort";

export function SummaryCards({
  perf,
  period,
  looks,
}: {
  perf: AgentPerf;
  period: Period;
  looks: Map<string | null, AgentLook>;
}) {
  const t = useTranslations("agentPerformance.summary");
  const tc = useTranslations("agentPerformance.cost");
  const short = usePeriodShort(period);
  const { summary } = perf;
  const series = perf.runs_series.map((p) => p.value);
  const delta =
    summary.total_cost_usd !== null && summary.prev_total_cost_usd !== null
      ? summary.total_cost_usd - summary.prev_total_cost_usd
      : null;

  return (
    <div style={s.cards}>
      <section style={s.card} aria-label={t("totalRuns", { period: short })}>
        <div style={s.cardLabel}>{t("totalRuns", { period: short })}</div>
        <div className="tnum" style={s.cardValue}>
          {summary.runs}
        </div>
        {series.length > 1 && (
          <div style={{ marginTop: "auto" }}>
            <Sparkline data={series} w={200} h={36} />
          </div>
        )}
      </section>

      <section style={s.card} aria-label={t("totalCost", { period: short })}>
        <div style={s.cardLabel}>{t("totalCost", { period: short })}</div>
        <div className="tnum" style={s.cardValue}>
          {formatUsd(summary.total_cost_usd)}
          {delta !== null && (
            <span
              title={t("costDelta")}
              style={{ fontSize: 14, fontWeight: 600, marginLeft: 8, letterSpacing: 0, color: delta <= 0 ? "var(--ok)" : "var(--warn)" }}
            >
              {formatUsdDelta(delta, usdDigits(summary.total_cost_usd))}
            </span>
          )}
        </div>
        <div style={s.cardNote}>
          <Badge>{tc("estimate")}</Badge>
          {summary.runs_without_cost > 0 && <div style={{ marginTop: 6 }}>{tc("missing", { count: summary.runs_without_cost })}</div>}
        </div>
      </section>

      <section style={s.card} aria-label={t("avgAcceptRate")}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 44 }}>
          <div style={s.cardLabel}>{t("avgAcceptRate")}</div>
          {summary.avg_accept_rate !== null && summary.decisions >= perf.min_decisions && (
            <CircularScore score={toPercent(summary.avg_accept_rate)} />
          )}
        </div>
        <div className="tnum" style={{ ...s.cardValue, marginTop: 8 }}>
          {formatPercent(summary.avg_accept_rate)}
        </div>
        <div style={s.cardNote}>
          {t("decisions", { count: summary.decisions })}
          <SmallSampleBadge decisions={summary.decisions} minDecisions={perf.min_decisions} />
        </div>
      </section>

      <MostActive agent={summary.most_active_agent} minDecisions={perf.min_decisions} looks={looks} />
    </div>
  );
}

function MostActive({
  agent,
  minDecisions,
  looks,
}: {
  agent: AgentPerf["summary"]["most_active_agent"];
  minDecisions: number;
  looks: Map<string | null, AgentLook>;
}) {
  const t = useTranslations("agentPerformance.summary");
  const look = agent && looks.get(agent.agent_id);
  const I = look ? Icon[look.icon] : null;
  return (
    <section style={s.card} aria-label={t("mostActive")}>
      <div style={s.cardLabel}>{t("mostActive")}</div>
      {!agent ? (
        <div style={s.cardValue}>{NO_VALUE}</div>
      ) : (
        <div style={{ ...s.agentCell, marginTop: 18, minWidth: 0 }}>
          {look && I && (
            <span style={agentIcon(look.color)}>
              <I size={16} />
            </span>
          )}
          <div style={{ minWidth: 0 }}>
            <div style={s.agentName}>{agent.agent_name}</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              {t("activeAgent", {
                runs: agent.runs,
                accept:
                  agent.accept_rate === null
                    ? t("activeNoAccept")
                    : t("activeAccept", { rate: formatPercent(agent.accept_rate), decisions: agent.decisions }),
              })}
              <SmallSampleBadge decisions={agent.decisions} minDecisions={minDecisions} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
