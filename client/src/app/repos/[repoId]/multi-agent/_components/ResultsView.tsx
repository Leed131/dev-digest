/* ResultsView — Multi-Agent Review results for one run: header (PR, totals,
   "Recent runs" switcher, Columns/Tabs switch, "Start new review"), the selected mode, "Where agents
   disagree", and the PR page's Run Trace drawer (imported in place) for
   ?trace=<runId>. Polls every 5 s while any column is running. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Button, ErrorState, Skeleton } from "@devdigest/ui";
import type { RepoMultiAgentRunSummary } from "@devdigest/shared";
import { useMultiAgentRun } from "@/lib/hooks/multiAgent";
import { ApiError } from "@/lib/api";
import RunTraceDrawer from "@/app/repos/[repoId]/pulls/[number]/_components/RunTraceDrawer";
import { VIEW_MODES, type ViewMode } from "../constants";
import { configureQuery, formatCost, toSeconds } from "../helpers";
import { s } from "../styles";
import { ColumnsView } from "./ColumnsView";
import { TabsView } from "./TabsView";
import { RunTerminalWatcher } from "./RunTerminalWatcher";
import { DisagreementBlock } from "./DisagreementBlock";
import { RecentRunsSwitcher } from "./RecentRunsSwitcher";

export function ResultsView({
  repoId,
  runId,
  traceRunId,
  recentRuns,
  onOpenTrace,
  onCloseTrace,
}: {
  repoId: string;
  runId: string;
  /** The repo's recent multi-agent runs (header switcher). */
  recentRuns: RepoMultiAgentRunSummary[];
  traceRunId: string | null;
  onOpenTrace: (runId: string) => void;
  onCloseTrace: () => void;
}) {
  const t = useTranslations("multiAgent");
  const router = useRouter();
  const qc = useQueryClient();
  const [mode, setMode] = React.useState<ViewMode>("columns");
  const [poll, setPoll] = React.useState(true);
  const { data: run, isLoading, isError, error, refetch } = useMultiAgentRun(runId, { poll });

  const anyRunning = (run?.columns ?? []).some((c) => c.status === "running");
  React.useEffect(() => {
    if (run) setPoll(anyRunning);
  }, [run, anyRunning]);

  const refresh = React.useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["multi-agent-run", runId] });
  }, [qc, runId]);

  if (isLoading) {
    return (
      <div style={s.page}>
        <Skeleton height={28} width={420} />
        <Skeleton height={240} />
      </div>
    );
  }

  if (isError || !run) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <ErrorState
        fullScreen
        title={notFound ? t("results.notFound") : t("results.loadFailed")}
        body={notFound ? t("results.notFoundBody") : error instanceof Error ? error.message : undefined}
        onRetry={notFound ? undefined : () => void refetch()}
      />
    );
  }

  const traceColumn = traceRunId ? run.columns.find((c) => c.run_id === traceRunId) : undefined;
  const agentIds = run.columns.map((c) => c.agent_id).filter((id): id is string => id !== null);

  return (
    <div style={s.page}>
      <header style={s.header}>
        <div style={s.spread}>
          <h1 style={s.h1}>
            {run.pr_number != null ? `${t("results.prLabel", { number: run.pr_number })} ` : ""}
            {run.pr_title ?? ""}
          </h1>
          <div style={{ ...s.row, gap: 8 }}>
            <RecentRunsSwitcher repoId={repoId} runs={recentRuns} currentRunId={run.id} />
            <div role="group" aria-label={t("results.viewMode")} style={s.switch}>
              {VIEW_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  style={{ ...s.switchBtn, ...(mode === m ? s.switchBtnOn : {}) }}
                >
                  {t(`results.${m}`)}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              kind="secondary"
              icon="Plus"
              onClick={() => router.push(`/repos/${repoId}/multi-agent?${configureQuery(run.pr_id, agentIds)}`)}
            >
              {t("results.startNew")}
            </Button>
          </div>
        </div>
        <span style={s.muted}>
          {t("results.summary", {
            count: run.agent_count,
            seconds: toSeconds(run.total_duration_ms),
            cost: run.total_cost_usd != null ? `$${formatCost(run.total_cost_usd)}` : t("results.costUnknown"),
          })}
        </span>
      </header>

      {run.columns.length === 0 ? (
        <span style={s.muted}>{t("results.noAgentsInRun")}</span>
      ) : mode === "columns" ? (
        <ColumnsView columns={run.columns} startedAt={run.ran_at} onViewTrace={onOpenTrace} onTerminal={refresh} />
      ) : (
        <>
          <TabsView multiRunId={run.id} prId={run.pr_id} columns={run.columns} onViewTrace={onOpenTrace} />
          {/* Tabs mode has no per-column cards streaming SSE — watch running
              columns here so a terminal column refreshes as fast as in Columns mode. */}
          {run.columns
            .filter((c) => c.status === "running")
            .map((c) => (
              <RunTerminalWatcher key={c.run_id} runId={c.run_id} onTerminal={refresh} />
            ))}
        </>
      )}

      <DisagreementBlock columns={run.columns} groups={run.conflicts} />

      {traceRunId && (
        <RunTraceDrawer
          key={traceRunId}
          runId={traceRunId}
          prNumber={run.pr_number ?? null}
          agentName={traceColumn?.agent_name ?? null}
          findings={traceColumn?.findings ?? []}
          running={traceColumn?.status === "running"}
          onClose={onCloseTrace}
        />
      )}
    </div>
  );
}
