/* EvalsTab — AgentEditor → Evals (design 5): latest eval metrics with deltas,
   the agent's eval cases with their last result, run / edit / delete, and the
   run history with "compare two runs" (same modal as the dashboard). */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, EmptyState, Icon, IconBtn, Skeleton } from "@devdigest/ui";
import type { Agent, EvalCaseListItem } from "@devdigest/shared";
import {
  useDeleteEvalCase,
  useEvalCases,
  useEvalRuns,
  useStartEvalRun,
} from "@/lib/hooks/evals";
import { notify } from "@/lib/contexts/toast";
import {
  CompareRunsModal,
  EvalCaseModal,
  RunsTable,
  METRIC_COLOR,
  caseChip,
  deltaPts,
  latestPair,
  pct,
  type EvalCaseModalMode,
} from "@/components/eval";
import { s } from "./styles";

function StatCard({
  label,
  value,
  color,
  delta,
}: {
  label: string;
  value: string;
  color?: string;
  delta?: number | null;
}) {
  const t = useTranslations("eval");
  return (
    <div style={s.stat}>
      <div style={s.statLabel}>{label}</div>
      <div style={s.statRow}>
        <span className="tnum" style={{ ...s.statValue, color: color ?? "var(--text-primary)" }}>
          {value}
        </span>
        {delta != null && delta !== 0 && (
          <span style={s.statDelta(delta > 0)}>
            {delta > 0 ? "▲" : "▼"} {t("metrics.pts", { n: Math.abs(delta) })}
          </span>
        )}
      </div>
    </div>
  );
}

function StatusIcon({ c }: { c: EvalCaseListItem }) {
  const t = useTranslations("eval");
  const st = c.last_result?.status;
  if (st === "passed")
    return <Icon.CheckCircle size={20} style={{ color: "var(--ok)" }} aria-label={t("tab.status.passed")} />;
  if (st === "failed" || st === "error")
    return <Icon.XCircle size={20} style={{ color: "var(--crit)" }} aria-label={t(`tab.status.${st}`)} />;
  return <span role="img" style={s.dot} aria-label={t("tab.status.never")} />;
}

export function EvalsTab({ agent }: { agent: Agent }) {
  const t = useTranslations("eval");
  const runs = useEvalRuns(agent.id);
  const running = !!runs.data?.some((r) => r.status === "running");
  const cases = useEvalCases(agent.id, running);
  // One more refresh when a run finishes, so the last case results show up.
  const wasRunning = React.useRef(running);
  React.useEffect(() => {
    if (wasRunning.current && !running) void cases.refetch();
    wasRunning.current = running;
  }, [running, cases]);
  const start = useStartEvalRun();
  const del = useDeleteEvalCase();
  const [modal, setModal] = React.useState<EvalCaseModalMode | null>(null);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [comparing, setComparing] = React.useState(false);
  const toggleRun = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur.slice(-1), id]));

  const { latest, previous } = latestPair(runs.data ?? []);
  const list = cases.data ?? [];
  const runnable = list.filter((c) => c.status === "active");
  const withResult = runnable.filter((c) => c.last_result);
  const passing = withResult.filter((c) => c.last_result?.status === "passed").length;

  const runAll = () =>
    start.mutate(
      { agentId: agent.id, body: { scope: "suite" } },
      { onError: (e) => notify.error((e as Error).message) },
    );
  const runOne = (c: EvalCaseListItem) =>
    start.mutate(
      { agentId: agent.id, body: { scope: "case", case_id: c.id } },
      { onError: (e) => notify.error((e as Error).message) },
    );
  const remove = (c: EvalCaseListItem) => {
    if (window.confirm(t("tab.deleteConfirm", { name: c.name }))) del.mutate(c.id, { onError: (e) => notify.error((e as Error).message) });
  };

  return (
    <div style={s.wrap}>
      {modal && <EvalCaseModal mode={modal} onClose={() => setModal(null)} />}
      {comparing && selected.length === 2 && (
        <CompareRunsModal runIds={[selected[0]!, selected[1]!]} onClose={() => setComparing(false)} />
      )}

      <div style={s.sectionHead}>
        <span style={s.sectionLabel}>
          <Icon.Gauge size={15} />
          {t("tab.metricsTitle")}
        </span>
        <Link href={`/eval/agents/${agent.id}`} className="mono" style={s.dashLink}>
          {t("tab.viewDashboard")}
        </Link>
      </div>
      <div style={s.stats}>
        <StatCard
          label={t("metrics.recall")}
          value={pct(latest?.metrics.recall)}
          color={METRIC_COLOR.recall}
          delta={deltaPts(previous?.metrics.recall, latest?.metrics.recall)}
        />
        <StatCard
          label={t("metrics.precision")}
          value={pct(latest?.metrics.precision)}
          color={METRIC_COLOR.precision}
          delta={deltaPts(previous?.metrics.precision, latest?.metrics.precision)}
        />
        <StatCard
          label={t("metrics.citationAccuracy")}
          value={pct(latest?.metrics.grounding_pass_rate)}
          color={METRIC_COLOR.citation}
          delta={deltaPts(previous?.metrics.grounding_pass_rate, latest?.metrics.grounding_pass_rate)}
        />
        <StatCard
          label={t("metrics.tracesPassed")}
          value={latest ? `${latest.metrics.cases_passed}/${latest.metrics.cases_total}` : "—"}
        />
      </div>

      <div style={s.casesHead}>
        <h2 style={s.h2}>{t("tab.cases")}</h2>
        {withResult.length > 0 && (
          <span style={s.passing(passing === runnable.length)}>
            {t("tab.passing", { passed: passing, total: runnable.length })}
          </span>
        )}
        <span style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
          <Button
            kind="secondary"
            icon="Play"
            loading={running || start.isPending}
            disabled={running || runnable.length === 0}
            onClick={runAll}
          >
            {t("tab.runAll")}
          </Button>
          <Button
            kind="primary"
            icon="Plus"
            onClick={() => setModal({ kind: "new", agentId: agent.id, agentName: agent.name })}
          >
            {t("tab.newCase")}
          </Button>
        </span>
      </div>

      {cases.isLoading && <Skeleton height={64} />}
      {!cases.isLoading && list.length === 0 && <EmptyState icon="FlaskConical" title={t("tab.empty")} />}
      <div style={s.list}>
        {list.map((c) => (
          <div key={c.id} style={s.row(c.status !== "active")} data-testid="eval-case-row">
            <StatusIcon c={c} />
            <div style={s.rowMain}>
              <div className="mono" style={s.caseName}>
                {c.name}
              </div>
              <div style={s.caseSub}>
                {c.status === "draft"
                  ? t("tab.draft")
                  : c.status === "disabled"
                    ? t("tab.disabled")
                    : c.last_result
                      ? t("tab.expectedGot", { expected: c.last_result.expected, got: c.last_result.got })
                      : t("tab.neverRun")}
              </div>
            </div>
            <span style={s.chip}>{caseChip(c.expectations)}</span>
            <IconBtn icon="Play" label={t("tab.run")} onClick={() => !running && runOne(c)} />
            <IconBtn
              icon="Edit"
              label={t("tab.edit")}
              onClick={() => setModal({ kind: "edit", item: c, agentName: agent.name })}
            />
            <IconBtn icon="Trash" label={t("tab.delete")} onClick={() => remove(c)} />
          </div>
        ))}
      </div>

      {(runs.data?.length ?? 0) > 0 && (
        <>
          <div style={s.casesHead}>
            <h2 style={s.h2}>{t("detail.recentRuns")}</h2>
            {selected.length > 0 && <span style={s.caseSub}>{t("detail.selected", { n: selected.length })}</span>}
            <span style={{ marginLeft: "auto" }} title={selected.length === 2 ? undefined : t("detail.compareHint")}>
              <Button kind="primary" icon="GitMerge" disabled={selected.length !== 2} onClick={() => setComparing(true)}>
                {t("detail.compare")}
              </Button>
            </span>
          </div>
          <RunsTable runs={runs.data ?? []} selectable selected={selected} onToggle={toggleRun} />
        </>
      )}
    </div>
  );
}
