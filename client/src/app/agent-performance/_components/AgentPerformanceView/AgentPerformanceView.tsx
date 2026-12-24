"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import type { AgentPerf } from "@devdigest/shared";
import { AppShell } from "@/components/app-shell";
import { PeriodPicker } from "@/components/period-picker";
import { useAgentPerformance } from "@/lib/hooks/performance";
import { usePeriodParam } from "@/lib/hooks/usePeriodParam";
import type { Period } from "@/lib/period";
import { AgentTable } from "./_components/AgentTable";
import { CostBreakdown } from "./_components/CostBreakdown";
import { SummaryCards } from "./_components/SummaryCards";
import { useTableView, type TableView } from "./_components/useTableView";
import { agentLooks } from "./helpers";
import { s } from "./styles";

/** Agent Performance: saved runs of all agents for one period. Read-only. */
export function AgentPerformanceView() {
  const t = useTranslations("agentPerformance");
  const [period, setPeriod] = usePeriodParam();
  const tableView = useTableView();
  const { data, isError, refetch } = useAgentPerformance(period);

  return (
    <AppShell crumb={[{ label: t("title") }]}>
      <div style={s.container}>
        <header style={s.header}>
          <div>
            <h1 style={s.h1}>{t("title")}</h1>
            <p style={s.subtitle}>{t("subtitle")}</p>
          </div>
          <PeriodPicker value={period} onChange={setPeriod} />
        </header>
        {isError ? (
          <ErrorState title={t("loadErrorTitle")} body={t("loadErrorBody")} onRetry={() => refetch()} />
        ) : !data ? (
          <Loading />
        ) : data.summary.runs === 0 ? (
          <EmptyState
            icon="Activity"
            title={t(data.has_runs_outside_period ? "empty.periodTitle" : "empty.neverTitle")}
            body={t(data.has_runs_outside_period ? "empty.periodBody" : "empty.neverBody")}
          />
        ) : (
          <Dashboard perf={data} period={period} tableView={tableView} />
        )}
      </div>
    </AppShell>
  );
}

function Loading() {
  const t = useTranslations("agentPerformance");
  return (
    <div role="status" aria-label={t("loading")}>
      <div style={s.cards}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={176} />
        ))}
      </div>
      <Skeleton height={240} />
    </div>
  );
}

function Dashboard({ perf, period, tableView }: { perf: AgentPerf; period: Period; tableView: TableView }) {
  const looks = agentLooks(perf.agents);
  return (
    <>
      <SummaryCards perf={perf} period={period} looks={looks} />
      <AgentTable rows={perf.agents} minDecisions={perf.min_decisions} period={period} looks={looks} view={tableView} />
      <CostBreakdown perf={perf} looks={looks} />
    </>
  );
}
