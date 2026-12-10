/* RunsTable — eval run rows (design 2 "Recent eval runs", design 3 "Recent runs").
   Every row exposes model, prompt version, dataset version and cost (AC-35). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Checkbox, Icon } from "@devdigest/ui";
import type { EvalRunSummary } from "@devdigest/shared";
import { MetricBar } from "../MetricBar";
import { METRIC_COLOR, money, shortDate } from "../helpers";
import { s } from "./styles";

export function RunsTable({
  runs,
  showAgent,
  selectable,
  selected = [],
  onToggle,
  onOpenAgent,
}: {
  runs: EvalRunSummary[];
  showAgent?: boolean;
  selectable?: boolean;
  selected?: string[];
  onToggle?: (id: string) => void;
  onOpenAgent?: (agentId: string) => void;
}) {
  const t = useTranslations("eval");
  const grid = s.grid(!!showAgent, !!selectable);
  return (
    <div style={s.card}>
      {selectable && (
        <div style={{ ...s.row(false), ...grid, ...s.head }}>
          <span />
          <span>{t("detail.table.ranAt")}</span>
          <span>{t("detail.table.version")}</span>
          <span>{t("metrics.recall")}</span>
          <span>{t("metrics.precision")}</span>
          <span>{t("metrics.citation")}</span>
          <span>{t("detail.table.pass")}</span>
          <span>{t("detail.table.cost")}</span>
        </div>
      )}
      {runs.map((r) => {
        const finished = r.status === "succeeded";
        const sel = selected.includes(r.id);
        const tip = t("detail.runTooltip", {
          model: r.model,
          prompt: r.prompt_version,
          dataset: r.dataset_version,
          cost: money(r.cost_usd),
          trials: r.trials,
        });
        return (
          <div key={r.id} style={{ ...s.row(sel), ...grid }} title={tip} data-testid="eval-run-row">
            {selectable && (
              <span>
                {finished && r.scope === "suite" ? (
                  <Checkbox checked={sel} onChange={() => onToggle?.(r.id)} />
                ) : null}
              </span>
            )}
            {showAgent && (
              <button style={s.agentBtn} onClick={() => onOpenAgent?.(r.agent_id)}>
                {r.agent_name ?? r.agent_id.slice(0, 8)}
              </button>
            )}
            <span className="mono" style={s.date}>
              {shortDate(r.started_at)}
            </span>
            <span className="mono" style={s.version}>
              v{r.prompt_version}
              {r.scope === "case" && <span style={s.dim}> · case</span>}
            </span>
            {finished ? (
              <>
                <MetricBar value={r.metrics.recall} color={METRIC_COLOR.recall} label={t("metrics.recall")} />
                <MetricBar value={r.metrics.precision} color={METRIC_COLOR.precision} label={t("metrics.precision")} />
                <MetricBar
                  value={r.metrics.grounding_pass_rate}
                  color={METRIC_COLOR.citation}
                  label={t("metrics.citation")}
                />
                <span className="mono tnum" style={s.pass}>
                  {r.metrics.cases_passed}/{r.metrics.cases_total}
                </span>
              </>
            ) : (
              <span style={{ ...s.status(r.status), gridColumn: "span 4" }}>
                {r.status === "running" ? <Icon.RefreshCw size={13} style={s.spin} /> : <Icon.XCircle size={13} />}
                {r.status === "running" ? t("dashboard.running") : `${t("dashboard.failed")} · ${r.error ?? ""}`}
              </span>
            )}
            {selectable && (
              <span className="mono tnum" style={s.date}>
                {money(r.cost_usd)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
