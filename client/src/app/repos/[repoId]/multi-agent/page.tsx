/* /repos/:repoId/multi-agent — Multi-Agent Review.
   No ?run → Configure step (pick an open PR + agents, run).
   ?run=<multiAgentRunId> → results (Columns / Tabs, "Where agents disagree").
   Client page: reads search params, queries and per-run SSE. */
"use client";

import React from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { useActiveRepo, useRepoNotFound } from "@/lib/contexts/repoContext";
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

  return (
    <AppShell crumb={crumb}>
      {runId ? (
        <ResultsView
          key={runId}
          repoId={repoId}
          runId={runId}
          traceRunId={traceRunId}
          onOpenTrace={(id) => setParam("trace", id)}
          onCloseTrace={() => setParam("trace", null)}
        />
      ) : (
        <ConfigureRun
          key={`${initialPr ?? ""}|${initialAgents.join(",")}`}
          repoId={repoId}
          initialPrId={initialPr}
          initialAgentIds={initialAgents}
        />
      )}
    </AppShell>
  );
}
