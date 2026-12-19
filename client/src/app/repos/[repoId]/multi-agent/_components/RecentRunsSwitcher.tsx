/* RecentRunsSwitcher — compact "Recent runs" dropdown in the results header:
   the repo's last multi-agent runs (any PR, newest first). Picking one opens
   it via ?run=<id>. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Dropdown } from "@devdigest/ui";
import type { RepoMultiAgentRunSummary } from "@devdigest/shared";
import { runHref } from "../helpers";

export function RecentRunsSwitcher({
  repoId,
  runs,
  currentRunId,
}: {
  repoId: string;
  runs: RepoMultiAgentRunSummary[];
  currentRunId: string;
}) {
  const t = useTranslations("multiAgent");
  const router = useRouter();
  if (runs.length === 0) return null;
  return (
    <Dropdown
      align="right"
      width={380}
      trigger={
        <Button size="sm" kind="secondary" icon="History" iconRight="ChevronDown">
          {t("results.recentRuns")}
        </Button>
      }
      items={runs.map((r) => ({
        icon: r.id === currentRunId ? "Check" : "GitPullRequest",
        label: `#${r.pr_number} · ${r.pr_title}`,
        hint: t("results.recentHint", {
          time: new Date(r.ran_at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }),
          count: r.agent_count,
        }),
        muted: r.id !== currentRunId,
        onClick: () => router.push(runHref(repoId, r.id)),
      }))}
    />
  );
}
