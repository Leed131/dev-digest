/* /repos/:repoId/multi-agent — Multi-Agent Review.
   ?run=<multiAgentRunId> → results of that run (Columns / Tabs, "Where agents disagree").
   No ?run → results of the repo's LATEST multi-agent run (any PR); Configure
   step when the repo has none yet.
   ?new=1 → Configure step (pick an open PR + agents, run); ?pr= / ?agents=
   pre-fill it (default PR: the latest run's).
   Client page: reads search params, queries and per-run SSE. */
"use client";

import React from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { Skeleton } from "@devdigest/ui";
import { useActiveRepo, useRepoNotFound } from "@/lib/contexts/repoContext";
import { useRepoMultiAgentRuns } from "@/lib/hooks/multiAgent";
import { NEW_RUN_PARAM, RECENT_RUNS_LIMIT } from "./constants";
import { runHref } from "./helpers";
import { s } from "./styles";
import { ConfigureRun } from "./_components/ConfigureRun";
import { ResultsView } from "./_components/ResultsView";

export default function MultiAgentReviewPage() {
  const t = useTranslations("multiAgent");
  const { repoId } = useParams<{ repoId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { activeRepo } = useActiveRepo();
  const repoNotFound = useRepoNotFound(repoId);

  const runId = search.get("run");
  const traceRunId = search.get("trace");
  const initialPr = search.get("pr");
  const initialAgents = (search.get("agents") ?? "").split(",").filter(Boolean);
  const forceConfigure = search.get(NEW_RUN_PARAM) === "1";
  const { data: recentData, isLoading: recentLoading } = useRepoMultiAgentRuns(repoId, {
    limit: RECENT_RUNS_LIMIT,
    enabled: !repoNotFound,
  });
  const recentRuns = recentData ?? [];
  const latest = recentRuns[0] ?? null;
  // Explicit ?run wins; otherwise show the latest run unless Configure is forced.
  const shownRunId = runId ?? (forceConfigure ? null : (latest?.id ?? null));

  const base = `/repos/${repoId}/multi-agent`;
  const setParam = (key: string, val: string | null) => {
    const sp = new URLSearchParams(search.toString());
    if (val == null) sp.delete(key);
    else sp.set(key, val);
    router.replace(sp.toString() ? `${base}?${sp.toString()}` : base);
  };

  const crumb = [
    { label: activeRepo?.full_name ?? repoId, mono: true, href: `/repos/${repoId}/pulls` },
    { label: t("title") },
  ];

  if (repoNotFound) {
    return (
      <AppShell crumb={crumb}>
        <RepoNotFound />
      </AppShell>
    );
  }

  // Wait for the repo's runs before choosing results vs Configure (and its default PR).
  const waitingForLatest = !runId && recentLoading;
  const configurePr = initialPr ?? latest?.pr_id ?? null;

  return (
    <AppShell crumb={crumb}>
      {waitingForLatest ? (
        <div style={s.page}>
          <Skeleton height={28} width={420} />
          <Skeleton height={240} />
        </div>
      ) : shownRunId ? (
        <ResultsView
          key={shownRunId}
          repoId={repoId}
          runId={shownRunId}
          recentRuns={recentRuns}
          traceRunId={traceRunId}
          onOpenTrace={(id) => setParam("trace", id)}
          onCloseTrace={() => setParam("trace", null)}
        />
      ) : (
        <ConfigureRun
          key={`${configurePr ?? ""}|${initialAgents.join(",")}`}
          repoId={repoId}
          initialPrId={configurePr}
          initialAgentIds={initialAgents}
          backHref={latest ? runHref(repoId, latest.id) : null}
        />
      )}
    </AppShell>
  );
}
