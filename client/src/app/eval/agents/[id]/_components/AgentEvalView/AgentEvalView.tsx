/* AgentEvalView — design 3: metric cards with deltas + sparklines, metric
   trend, recent runs with selection, and the Compare modal (design 4). */
"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Dropdown, EmptyState, Icon, LineChart, MetricCard, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import {
  CompareRunsModal,
  METRIC_COLOR,
  RunsTable,
  datasetChanged,
  latestPair,
  regressions,
  suiteHistory,
} from "@/components/eval";
import { useAgent, useAgents } from "@/lib/hooks/agents";
import { useEvalCases, useEvalRuns, useStartEvalRun } from "@/lib/hooks/evals";
import { notify } from "@/lib/contexts/toast";
import { s } from "./styles";

const ratio = (v: number | null | undefined) => (v == null ? 0 : v);

export function AgentEvalView({ agentId }: { agentId: string }) {
  const t = useTranslations("eval");
  const router = useRouter();
  const { data: agent } = useAgent(agentId);
  const { data: agents = [] } = useAgents();
  const runsQ = useEvalRuns(agentId);
  const cases = useEvalCases(agentId);
  const start = useStartEvalRun();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [comparing, setComparing] = React.useState(false);

  const runs = runsQ.data ?? [];
  const history = suiteHistory(runs);
  const { latest, previous } = latestPair(runs);
  const running = runs.some((r) => r.status === "running");
  const activeCases = (cases.data ?? []).filter((c) => c.status === "active").length;
  const regs = regressions(previous, latest);
  const dsChanged = datasetChanged(previous, latest);

  const crumb = [
    { label: t("dashboard.crumbLab") },
    { label: t("dashboard.crumb"), href: "/eval" },
    { label: agent?.name ?? "…" },
  ];

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur.slice(-1), id]));

  const run = () =>
    start.mutate(
      { agentId, body: { scope: "suite" } },
      { onError: (e) => notify.error((e as Error).message) },
    );

  const series = [
    { name: t("metrics.recall"), color: METRIC_COLOR.recall, data: history.map((r) => ratio(r.metrics.recall)) },
    { name: t("metrics.precision"), color: METRIC_COLOR.precision, data: history.map((r) => ratio(r.metrics.precision)) },
    {
      name: t("metrics.citation"),
      color: METRIC_COLOR.citation,
      data: history.map((r) => ratio(r.metrics.grounding_pass_rate)),
    },
  ];
  const allValues = series.flatMap((x) => x.data);
  const yMin = allValues.length ? Math.max(0, Math.floor((Math.min(...allValues) - 0.05) * 10) / 10) : 0;
  const datasetBreaks = history
    .map((r, i) => (i > 0 && r.dataset_version !== history[i - 1]!.dataset_version ? r : null))
    .filter((r) => r !== null);

  const regMetricLabel = (m: string) =>
    m === "recall" ? t("metrics.recall") : m === "precision" ? t("metrics.precision") : t("metrics.citation");

  return (
    <AppShell crumb={crumb}>
      {comparing && selected.length === 2 && (
        <CompareRunsModal runIds={[selected[0]!, selected[1]!]} onClose={() => setComparing(false)} />
      )}
      <div style={s.page}>
        <Link href="/eval" style={s.back}>
          <Icon.ChevronLeft size={16} />
          {t("detail.allAgents")}
        </Link>
        <div style={s.header}>
          <div>
            <div style={s.titleRow}>
              <h1 style={s.h1}>{agent?.name ?? "…"}</h1>
              {agent && (
                <span className="mono" style={s.modelChip}>
                  {agent.model}
                </span>
              )}
            </div>
            <p style={s.subtitle}>{t("detail.subtitle", { runs: history.length, cases: activeCases })}</p>
          </div>
          <div style={s.actions}>
            <Dropdown
              align="right"
              width={260}
              trigger={
                <Button kind="secondary" icon="Cpu" iconRight="ChevronDown">
                  {agent?.name ?? "…"}
                </Button>
              }
              items={agents.map((a) => ({ label: a.name, icon: "Cpu", onClick: () => router.push(`/eval/agents/${a.id}`) }))}
            />
            <Button kind="primary" icon="Play" loading={running || start.isPending} disabled={running} onClick={run}>
              {running ? t("detail.running") : t("detail.runEval")}
            </Button>
          </div>
        </div>

        {latest && previous && (
          <div style={s.banner(regs.length > 0 || dsChanged)} role="status">
            <Icon.AlertTriangle size={17} style={{ color: regs.length > 0 || dsChanged ? "var(--warn)" : "var(--ok)" }} />
            {dsChanged ? (
              <span>{t("detail.datasetChanged", { from: previous.dataset_version, to: latest.dataset_version })}</span>
            ) : regs.length > 0 ? (
              <span>
                <b>{regs.map((r) => t("detail.regression", { metric: regMetricLabel(r.metric), pts: r.pts })).join(", ")}</b>{" "}
                {t("detail.regressionTail", { version: latest.prompt_version })}
              </span>
            ) : (
              <span>
                <b>{t("detail.improved", { version: latest.prompt_version })}</b> — {t("detail.improvedTail")}
              </span>
            )}
          </div>
        )}

        {runsQ.isLoading && <Skeleton height={140} />}
        {!runsQ.isLoading && runs.length === 0 && <EmptyState icon="FlaskConical" title={t("detail.noRuns")} />}

        {latest && (
          <div style={s.cards}>
            <MetricCard
              label={t("metrics.recall").toUpperCase()}
              value={Math.round(ratio(latest.metrics.recall) * 100)}
              suffix="%"
              delta={previous && !dsChanged ? ratio(latest.metrics.recall) - ratio(previous.metrics.recall) : undefined}
              color={METRIC_COLOR.recall}
              trend={series[0]!.data.length > 1 ? series[0]!.data : undefined}
            />
            <MetricCard
              label={t("metrics.precision").toUpperCase()}
              value={Math.round(ratio(latest.metrics.precision) * 100)}
              suffix="%"
              delta={previous && !dsChanged ? ratio(latest.metrics.precision) - ratio(previous.metrics.precision) : undefined}
              color={METRIC_COLOR.precision}
              trend={series[1]!.data.length > 1 ? series[1]!.data : undefined}
            />
            <MetricCard
              label={t("metrics.citationAccuracy").toUpperCase()}
              value={Math.round(ratio(latest.metrics.grounding_pass_rate) * 100)}
              suffix="%"
              delta={
                previous && !dsChanged
                  ? ratio(latest.metrics.grounding_pass_rate) - ratio(previous.metrics.grounding_pass_rate)
                  : undefined
              }
              color={METRIC_COLOR.citation}
              trend={series[2]!.data.length > 1 ? series[2]!.data : undefined}
            />
          </div>
        )}

        {history.length > 0 && (
          <div style={s.chartCard}>
            <div style={s.chartHead}>
              <span style={s.section}>
                <Icon.TrendingUp size={15} />
                {t("detail.trend")}
              </span>
              <span style={s.legend}>
                {series.map((x) => (
                  <span key={x.name} style={s.legendItem}>
                    <span style={s.legendLine(x.color)} />
                    {x.name}
                  </span>
                ))}
              </span>
            </div>
            {history.length > 1 ? (
              <LineChart series={series} w={1400} h={300} yMin={yMin} yMax={1} curve="linear" endDot />
            ) : (
              <div style={s.dim}>{t("detail.trendEmpty")}</div>
            )}
            {datasetBreaks.length > 0 && (
              <div style={s.breaks}>
                <Icon.AlertTriangle size={13} />
                {datasetBreaks.map((r) => `v${r.prompt_version}: ${t("detail.datasetMarker")} (${r.dataset_version})`).join(" · ")}
              </div>
            )}
          </div>
        )}

        {runs.length > 0 && (
          <>
            <div style={s.runsHead}>
              <span style={s.section}>
                <Icon.History size={15} />
                {t("detail.recentRuns")}
              </span>
              {selected.length > 0 && <span style={s.dim}>{t("detail.selected", { n: selected.length })}</span>}
              <span style={{ marginLeft: "auto" }} title={selected.length === 2 ? undefined : t("detail.compareHint")}>
                <Button kind="primary" icon="GitMerge" disabled={selected.length !== 2} onClick={() => setComparing(true)}>
                  {t("detail.compare")}
                </Button>
              </span>
            </div>
            <RunsTable runs={runs} selectable selected={selected} onToggle={toggle} />
          </>
        )}
      </div>
    </AppShell>
  );
}
