import React from "react";
import { useTranslations } from "next-intl";
import type { AgentPerfRow } from "@devdigest/shared";
import { formatUsd, usdDigits } from "@/lib/format-metrics";
import { s } from "../styles";

/** Expanded row: what the averages are made of. Uses data already on the page. */
export function RowDetail({ row }: { row: AgentPerfRow }) {
  const t = useTranslations("agentPerformance.detail");
  const tc = useTranslations("agentPerformance.cost");
  const severity = row.findings_by_severity;
  return (
    <div style={s.detail}>
      <Item label={t("runs")}>
        {t("runsValue", { done: row.runs - row.unsuccessful_runs, unsuccessful: row.unsuccessful_runs })}
      </Item>
      <Item label={t("decisions")}>
        {t("decisionsValue", { accepted: row.accepted, dismissed: row.dismissed, pending: row.pending })}
        {row.findings_without_details > 0 && (
          <div style={s.muted}>{t("withoutDetails", { count: row.findings_without_details })}</div>
        )}
      </Item>
      <Item label={t("severity")}>
        {t("severityValue", {
          critical: severity.CRITICAL,
          warning: severity.WARNING,
          suggestion: severity.SUGGESTION,
        })}
      </Item>
      <Item label={t("cost")}>
        <span className="mono tnum">{formatUsd(row.total_cost_usd)}</span>
        {row.runs_without_cost > 0 && <div style={s.muted}>{tc("missing", { count: row.runs_without_cost })}</div>}
      </Item>
      {row.cost_by_model.length > 0 && (
        <Item label={t("costByModel")}>
          {row.cost_by_model.map((m) => (
            <div key={m.key ?? ""} className="mono tnum">
              {m.key ?? tc("unknownModel")} {formatUsd(m.value, usdDigits(row.total_cost_usd))}
            </div>
          ))}
        </Item>
      )}
    </div>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={s.detailLabel}>{label}</div>
      <div style={{ fontSize: 13 }}>{children}</div>
    </div>
  );
}
