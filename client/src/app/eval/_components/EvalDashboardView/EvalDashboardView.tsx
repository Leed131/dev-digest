/* EvalDashboardView — design 2: agents with their latest eval metrics and a
   recall sparkline, plus the most recent eval runs across all agents. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, EmptyState, ErrorState, Icon, Skeleton, Sparkline } from "@devdigest/ui";
import type { EvalAgentOverview } from "@devdigest/shared";
import { AppShell } from "@/components/app-shell";
import { METRIC_COLOR, RunsTable, pct, shortDate } from "@/components/eval";
import { useEvalDashboard, useRunAllEvals } from "@/lib/hooks/evals";
import { notify } from "@/lib/contexts/toast";
import { s } from "./styles";

function AgentRow({ a, onOpen }: { a: EvalAgentOverview; onOpen: () => void }) {
  const t = useTranslations("eval");
  const r = a.last_run;
  const trend = a.recall_trend.filter((v): v is number => v != null);
  const sub = !r
    ? t("dashboard.neverRun", { n: a.cases_active })
    : r.status === "running"
      ? t("dashboard.running")
      : r.status === "failed"
        ? `${t("dashboard.failed")} · ${r.error ?? ""}`
        : t("dashboard.lastRun", {
            version: r.prompt_version,
            date: shortDate(r.started_at),
            passed: r.metrics.cases_passed,
            total: r.metrics.cases_total,
          });
  const done = r?.status === "succeeded" ? r : null;
  return (
    <button style={s.agentRow} onClick={onOpen} data-testid="eval-agent-row">
      <span style={s.agentIcon}>
        <Icon.Cpu size={20} />
      </span>
      <span style={s.agentMain}>
        <span style={s.agentTitle}>
          <span style={s.agentName}>{a.name}</span>
          <span className="mono" style={s.modelChip}>
            {a.model}
          </span>
        </span>
        <span style={s.agentSub}>{sub}</span>
      </span>
      <span style={s.spark}>{trend.length > 1 && <Sparkline data={trend} color={METRIC_COLOR.recall} w={86} h={30} />}</span>
      {(
        [
          ["recallShort", done?.metrics.recall, METRIC_COLOR.recall],
          ["precisionShort", done?.metrics.precision, METRIC_COLOR.precision],
          ["citationShort", done?.metrics.grounding_pass_rate, METRIC_COLOR.citation],
        ] as const
      ).map(([k, v, c]) => (
        <span key={k} style={s.metric}>
          <span style={s.metricLabel}>{t(`metrics.${k}`)}</span>
          <span className="tnum" style={{ ...s.metricValue, color: c }}>
            {pct(v)}
          </span>
        </span>
      ))}
      <Icon.ChevronRight size={18} style={{ color: "var(--text-muted)" }} />
    </button>
  );
}

export function EvalDashboardView() {
  const t = useTranslations("eval");
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useEvalDashboard();
  const runAll = useRunAllEvals();
  const crumb = [{ label: t("dashboard.crumbLab") }, { label: t("dashboard.crumb") }];

  const onRunAll = () =>
    runAll.mutate(undefined, {
      onSuccess: (r) => notify.info(t("dashboard.runAllStarted", { n: r.started.length })),
      onError: (e) => notify.error((e as Error).message),
    });
  const open = (agentId: string) => router.push(`/eval/agents/${agentId}`);

  return (
    <AppShell crumb={crumb}>
      <div style={s.page}>
        <div style={s.header}>
          <div>
            <h1 style={s.h1}>{t("dashboard.title")}</h1>
            <p style={s.subtitle}>{t("dashboard.subtitle")}</p>
          </div>
          <Button kind="primary" icon="Play" loading={runAll.isPending} onClick={onRunAll}>
            {t("dashboard.runAll")}
          </Button>
        </div>

        {isLoading && <Skeleton height={240} />}
        {isError && <ErrorState title={t("dashboard.loading")} onRetry={() => refetch()} />}
        {data && data.agents.length === 0 && <EmptyState icon="Gauge" title={t("dashboard.empty")} />}

        {data && data.agents.length > 0 && (
          <>
            <div style={s.section}>
              <Icon.Cpu size={15} />
              {t("dashboard.agents")}
            </div>
            <div style={s.agents}>
              {data.agents.map((a) => (
                <AgentRow key={a.agent_id} a={a} onOpen={() => open(a.agent_id)} />
              ))}
            </div>
            {data.recent_runs.length > 0 && (
              <>
                <div style={{ ...s.section, marginTop: 34 }}>
                  <Icon.History size={15} />
                  {t("dashboard.recentRuns")}
                </div>
                <RunsTable runs={data.recent_runs} showAgent onOpenAgent={open} />
              </>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
