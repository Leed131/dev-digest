/* CompareRunsModal — two runs of one agent: metric deltas + system-prompt diff
   (design 4). Warns when the dataset versions differ (AC-34); Promote restores
   the newer run's prompt + model on the agent after a confirm (AC-37). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Icon, Modal } from "@devdigest/ui";
import type { EvalRunDetail } from "@devdigest/shared";
import { useEvalRun, usePromoteEvalRun } from "@/lib/hooks/evals";
import { notify } from "@/lib/contexts/toast";
import { deltaPts, lineDiff, METRIC_COLOR, money } from "../helpers";
import { s } from "./styles";

function MetricDelta({
  label,
  before,
  after,
  color,
  cost,
}: {
  label: string;
  before: number | null;
  after: number | null;
  color: string;
  cost?: boolean;
}) {
  const t = useTranslations("eval");
  const fmt = (v: number | null) => (v == null ? "—" : cost ? money(v).replace("$", "") : `${Math.round(v * 100)}%`);
  const d = cost
    ? before == null || after == null
      ? null
      : after - before
    : deltaPts(before, after);
  // For cost, cheaper is better; for metrics, higher is better.
  const good = d == null || d === 0 ? null : cost ? d < 0 : d > 0;
  return (
    <div style={s.card}>
      <div style={s.cardLabel}>{label}</div>
      <div style={s.cardRow}>
        <span className="tnum" style={s.before}>{fmt(before)}</span>
        <Icon.ArrowRight size={14} style={{ color: "var(--text-muted)" }} />
        <span className="tnum" style={{ ...s.after, color }}>{fmt(after)}</span>
        {d != null && d !== 0 && (
          <span className="tnum" style={s.delta(good)}>
            {d > 0 ? "▲" : "▼"} {cost ? Math.abs(d).toFixed(d < 0.01 ? 4 : 2) : t("metrics.pts", { n: Math.abs(d) })}
          </span>
        )}
      </div>
    </div>
  );
}

function CompareBody({ a, b, onClose }: { a: EvalRunDetail; b: EvalRunDetail; onClose: () => void }) {
  const t = useTranslations("eval");
  const promote = usePromoteEvalRun();
  const [oldRun, newRun] = a.started_at <= b.started_at ? [a, b] : [b, a];
  const diff = lineDiff(oldRun.config.system_prompt, newRun.config.system_prompt);
  const samePrompt = diff.every((l) => l.kind === "same");
  const skills = (r: EvalRunDetail) => r.config.skills.map((x) => x.name).join(", ") || t("compare.none");
  const modelChanged = oldRun.model !== newRun.model;
  const skillsChanged = skills(oldRun) !== skills(newRun);

  const doPromote = async () => {
    if (!window.confirm(t("compare.promoteConfirm", { v: newRun.prompt_version }))) return;
    try {
      const res = await promote.mutateAsync(newRun.id);
      notify.success(t("compare.promoted", { v: newRun.prompt_version, now: res.version }));
      onClose();
    } catch (e) {
      notify.error((e as Error).message);
    }
  };

  return (
    <Modal
      width={1120}
      title={t("compare.title", { from: oldRun.prompt_version, to: newRun.prompt_version })}
      subtitle={t("compare.subtitle", { cases: newRun.metrics.cases_total })}
      onClose={onClose}
      footer={
        <div style={{ display: "flex", gap: 10 }}>
          <Button kind="secondary" onClick={onClose}>
            {t("compare.close")}
          </Button>
          <Button kind="primary" icon="GitBranch" loading={promote.isPending} onClick={doPromote}>
            {t("compare.promote", { v: newRun.prompt_version })}
          </Button>
        </div>
      }
    >
      <div style={s.body}>
        {oldRun.dataset_version !== newRun.dataset_version && (
          <div style={s.warn} role="alert">
            <Icon.AlertTriangle size={15} />
            {t("detail.datasetChanged", { from: oldRun.dataset_version, to: newRun.dataset_version })}
          </div>
        )}
        <div style={s.cards}>
          <MetricDelta label={t("metrics.recall")} before={oldRun.metrics.recall} after={newRun.metrics.recall} color={METRIC_COLOR.recall} />
          <MetricDelta label={t("metrics.precision")} before={oldRun.metrics.precision} after={newRun.metrics.precision} color={METRIC_COLOR.precision} />
          <MetricDelta
            label={t("metrics.citation")}
            before={oldRun.metrics.grounding_pass_rate}
            after={newRun.metrics.grounding_pass_rate}
            color={METRIC_COLOR.citation}
          />
          <MetricDelta label={t("metrics.cost")} before={oldRun.cost_usd} after={newRun.cost_usd} color="var(--text-primary)" cost />
        </div>

        <div style={s.sectionLabel}>
          <Icon.FileText size={15} />
          {t("compare.promptDiff")}
        </div>
        <div style={s.legend}>
          <span style={s.swatch("var(--crit-bg)")} /> {t("compare.old", { v: oldRun.prompt_version })}
          <span style={{ ...s.swatch("var(--ok-bg)"), marginLeft: 18 }} /> {t("compare.new", { v: newRun.prompt_version })}
        </div>
        <div className="mono" style={s.diff} data-testid="prompt-diff">
          {samePrompt && <div style={s.dim}>{t("compare.samePrompt")}</div>}
          {diff.map((l, i) => (
            <div key={i} style={s.diffLine(l.kind)}>
              {l.text || " "}
            </div>
          ))}
        </div>
        {(modelChanged || skillsChanged) && (
          <div style={s.other}>
            <b>{t("compare.otherChanges")}</b>
            {modelChanged && <div>{t("compare.modelChanged", { from: oldRun.model, to: newRun.model })}</div>}
            {skillsChanged && <div>{t("compare.skillsChanged", { from: skills(oldRun), to: skills(newRun) })}</div>}
          </div>
        )}
      </div>
    </Modal>
  );
}

export function CompareRunsModal({ runIds, onClose }: { runIds: [string, string]; onClose: () => void }) {
  const a = useEvalRun(runIds[0]);
  const b = useEvalRun(runIds[1]);
  if (!a.data || !b.data) return null;
  return <CompareBody a={a.data} b={b.data} onClose={onClose} />;
}
