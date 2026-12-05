/* PrDetailView — the PR detail screen body: header + Overview / Agent runs /
   Files changed tabs + the run trace drawer. Tab and open trace live in the
   URL (?tab, ?trace). The route is keyed by PR number; every PR API is keyed
   by the row's uuid, resolved via the (cached) pulls list. */
"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Skeleton, ErrorState } from "@devdigest/ui";
import type { FindingRecord } from "@devdigest/shared";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { usePullDetail, usePulls } from "@/lib/hooks";
import {
  usePrReviews,
  useCancelRun,
  usePrActiveRuns,
  usePrRuns,
  useDeleteRun,
  useRefreshPrRuns,
} from "@/lib/hooks/reviews";
import { useActiveRepo, useRepoNotFound } from "@/lib/repo-context";
import { ApiError } from "@/lib/api";
import { githubPrUrl } from "@/lib/github-urls";
import { PrDetailHeader } from "../PrDetailHeader";
import { OverviewTab } from "../OverviewTab";
import { FindingsTab } from "../FindingsTab";
import { DiffTab } from "../DiffTab";
import { RunTraceDrawer } from "../RunTraceDrawer";
import { s } from "./styles";

export function PrDetailView({ repoId, number }: { repoId: string; number: string }) {
  const t = useTranslations("prReview");
  const search = useSearchParams();
  const router = useRouter();
  const { activeRepo } = useActiveRepo();
  const repoNotFound = useRepoNotFound(repoId);
  const { data: pulls, isLoading: pullsLoading } = usePulls(repoId);
  const prId = pulls?.find((p) => p.number === Number(number))?.id ?? null;
  const { data: pr, isLoading: detailLoading, isError, error, refetch } = usePullDetail(prId);
  const isLoading = pullsLoading || (prId != null && detailLoading);
  const { data: reviews } = usePrReviews(prId);

  // Live run tracking is SERVER-SOURCED (agent_runs status='running'): survives
  // navigation AND reload, and self-clears via polling when runs finish.
  const { data: activeRuns } = usePrActiveRuns(prId);
  const { data: prRuns } = usePrRuns(prId);
  const deleteRun = useDeleteRun(prId);
  const cancel = useCancelRun();
  const refreshRuns = useRefreshPrRuns(prId);
  const liveRunIds = (activeRuns ?? []).map((r) => r.run_id);
  // A run finishing while another tab is open refreshes reviews + smart diff.
  const prevLiveCount = React.useRef(0);
  React.useEffect(() => {
    if (prevLiveCount.current > 0 && liveRunIds.length === 0) refreshRuns();
    prevLiveCount.current = liveRunIds.length;
  });

  const tab = search.get("tab") ?? "overview";
  const traceRunId = search.get("trace");
  const setParams = (updates: Record<string, string | null>) => {
    const sp = new URLSearchParams(search.toString());
    for (const [key, val] of Object.entries(updates)) {
      if (val == null) sp.delete(key);
      else sp.set(key, val);
    }
    const qs = sp.toString();
    router.replace(`/repos/${repoId}/pulls/${number}${qs ? `?${qs}` : ""}`);
  };
  const setParam = (key: string, val: string | null) => setParams({ [key]: val });
  // ?file/?line only mean something on the diff tab: leaving it clears them.
  const setTab = (next: string) =>
    setParams(next === "diff" ? { tab: next } : { tab: next, file: null, line: null });

  // Deep link into Files changed (?tab=diff&file=&line=). Every request gets a
  // fresh nonce so clicking the same item twice scrolls twice.
  const [focusNonce, setFocusNonce] = React.useState(0);
  const openFile = (path: string, line?: number) => {
    setFocusNonce((n) => n + 1);
    setParams({ tab: "diff", file: path, line: line != null ? String(line) : null });
  };
  const focusFile = search.get("file");
  const focusLineParam = Number(search.get("line"));
  const focusLine = Number.isInteger(focusLineParam) && focusLineParam > 0 ? focusLineParam : null;
  const diffFocus = React.useMemo(
    () => (focusFile ? { path: focusFile, line: focusLine, nonce: focusNonce } : undefined),
    [focusFile, focusLine, focusNonce],
  );

  // Reviews come newest-first; each is its own run (grouped into accordions).
  const runs = React.useMemo(() => reviews ?? [], [reviews]);
  const allFindings: FindingRecord[] = React.useMemo(() => runs.flatMap((r) => r.findings), [runs]);
  const lethalTrifecta = allFindings.filter((f) => f.kind === "lethal_trifecta");
  const traceRun = runs.find((r) => r.run_id === traceRunId);

  // The real "owner/repo" (null until the repo is loaded) — used to build
  // github.com deep-links for the header and finding file references.
  const repoFullName = activeRepo?.full_name ?? null;
  const crumb = [
    { label: repoFullName ?? repoId, mono: true, href: `/repos/${repoId}/pulls` },
    { label: t("list.breadcrumb"), href: `/repos/${repoId}/pulls` },
    { label: t("detail.prNumber", { number }), mono: true },
  ];

  const handleDelete = (id: string) => {
    if (window.confirm(t("detail.confirmDeleteRun"))) deleteRun.mutate(id);
  };

  // Stale/unknown :repoId → friendly empty state instead of a 404 error.
  if (repoNotFound) {
    return (
      <AppShell crumb={crumb}>
        <RepoNotFound />
      </AppShell>
    );
  }

  if (isLoading) {
    return (
      <AppShell crumb={crumb}>
        <div style={s.loading}>
          <Skeleton height={28} width={420} />
          <Skeleton height={16} width={300} />
          <Skeleton height={200} />
        </div>
      </AppShell>
    );
  }

  if (isError || !pr) {
    return (
      <AppShell crumb={crumb}>
        <ErrorState
          fullScreen
          title={t("detail.loadErrorTitle")}
          body={error instanceof ApiError ? error.message : t("detail.loadErrorBody", { number })}
          onRetry={() => refetch()}
        />
      </AppShell>
    );
  }

  return (
    <AppShell crumb={crumb}>
      <PrDetailHeader
        pr={pr}
        prId={prId}
        tab={tab}
        findingsCount={allFindings.length}
        githubUrl={repoFullName ? githubPrUrl(repoFullName, pr.number) : null}
        onSetTab={setTab}
        onRunStart={() => setTab("findings")}
      />

      <div style={s.body}>
        {tab === "overview" && (
          <OverviewTab
            prId={prId}
            repoId={repoId}
            repoFullName={repoFullName}
            headSha={pr.head_sha}
            pr={pr}
            reviews={runs}
            onRunStart={() => setTab("findings")}
            onOpenFile={openFile}
          />
        )}

        {tab === "findings" && (
          <FindingsTab
            prId={prId}
            liveRunIds={liveRunIds}
            reviewRunning={liveRunIds.length > 0}
            lethalTrifecta={lethalTrifecta}
            runs={runs}
            prRuns={prRuns}
            prCommits={pr.commits}
            repoFullName={repoFullName}
            headSha={pr.head_sha}
            cancelMutation={cancel}
            onOpenTrace={(id) => setParam("trace", id)}
            onDelete={handleDelete}
            onRunDone={refreshRuns}
            focusFindingId={search.get("finding")}
          />
        )}

        {tab === "diff" && (
          <DiffTab
            prId={prId}
            files={pr.files}
            reviews={runs}
            canComment={pr.status === "open"}
            focus={diffFocus}
          />
        )}
      </div>

      {prId && traceRunId && (
        <RunTraceDrawer
          runId={traceRunId}
          prNumber={pr.number}
          findings={traceRun?.findings ?? []}
          agentName={traceRun?.agent_name ?? null}
          onClose={() => setParam("trace", null)}
        />
      )}
    </AppShell>
  );
}
