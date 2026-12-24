import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Donut, SectionLabel, type DonutSegment } from "@devdigest/ui";
import type { AgentPerf } from "@devdigest/shared";
import { formatUsd, usdDigits } from "@/lib/format-metrics";
import { DELETED_LOOK, MODEL_COLORS } from "../constants";
import type { AgentLook } from "../helpers";
import { s } from "../styles";

/** The same total split two ways, with a note on where the money figures come from. */
export function CostBreakdown({ perf, looks }: { perf: AgentPerf; looks: Map<string | null, AgentLook> }) {
  const t = useTranslations("agentPerformance.cost");
  const tt = useTranslations("agentPerformance.table");
  const { summary } = perf;

  const byAgent = perf.cost_by_agent.map((c) => ({
    label: c.key === null ? tt("deletedAgents") : c.label,
    value: c.value,
    color: (looks.get(c.key) ?? DELETED_LOOK).color,
  }));
  const byModel = perf.cost_by_model.map((c, i) => ({
    label: c.key ?? t("unknownModel"),
    value: c.value,
    color: MODEL_COLORS[i % MODEL_COLORS.length]!,
  }));

  return (
    <section>
      <SectionLabel icon="DollarSign" right={<Badge>{t("estimate")}</Badge>}>
        {t("title")}
      </SectionLabel>
      <div style={s.breakdown}>
        <BreakdownCard title={t("byAgent")} segments={byAgent} total={summary.total_cost_usd} />
        <BreakdownCard title={t("byModel")} segments={byModel} total={summary.total_cost_usd} />
      </div>
      <p style={s.costNotes}>
        {summary.runs_without_cost > 0 && `${t("missing", { count: summary.runs_without_cost })} `}
        {t("source")}
        <br />
        {t("billing")}
      </p>
    </section>
  );
}

function BreakdownCard({ title, segments, total }: { title: string; segments: DonutSegment[]; total: number | null }) {
  const t = useTranslations("agentPerformance.cost");
  return (
    <section style={s.breakdownCard} aria-label={title}>
      <div style={s.breakdownTitle}>{title}</div>
      {segments.length === 0 ? (
        <p style={s.muted}>{t("none")}</p>
      ) : (
        <>
          <Donut segments={segments} size={150} stroke={26} formatValue={(value) => formatUsd(value, usdDigits(total))} />
          <div style={s.breakdownTotal}>
            {t("total")} <span className="mono tnum">{formatUsd(total)}</span>
          </div>
        </>
      )}
    </section>
  );
}
