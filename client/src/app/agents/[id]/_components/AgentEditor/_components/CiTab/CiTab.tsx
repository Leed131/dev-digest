"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, ErrorState, SectionLabel, Skeleton } from "@devdigest/ui";
import type { Agent } from "@devdigest/shared";
import { CiRunsTable } from "@/components/ci-runs-table";
import { useCiAgentOverview, useCiLastSync, useCiSyncOnMount } from "@/lib/hooks/ci-runs";
import { ExportWizard } from "./ExportWizard";
import { FailOnSelect } from "./FailOnSelect";
import { InstallationsTable } from "./InstallationsTable";

type WizardMode = "add" | "update" | null;

/** Agent editor CI tab (AC-49–AC-54). */
export function CiTab({ agent }: { agent: Agent }) {
  const t = useTranslations("ciRuns.tab");
  const tp = useTranslations("ciRuns.page");
  const overview = useCiAgentOverview(agent.id);
  const sync = useCiSyncOnMount();
  const { data: lastSync } = useCiLastSync();
  const [mode, setMode] = useState<WizardMode>(null);
  const installations = overview.data?.installations ?? [];

  if (overview.isLoading) return <Skeleton height={120} />;
  if (overview.isError) return <ErrorState onRetry={() => overview.refetch()} />;

  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 18 }}>
      <ExportWizard
        agent={agent}
        open={mode !== null}
        onClose={() => setMode(null)}
        {...(mode === "update" ? { installations } : {})}
      />
      {installations.length === 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
          <div style={{ fontSize: 15, fontWeight: 600 }}>{t("notInCiTitle")}</div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{t("notInCiBody")}</div>
          <Button kind="primary" icon="Workflow" onClick={() => setMode("add")}>
            {t("addToCi")}
          </Button>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{t("deploymentTitle")}</h2>
              <Badge dot color="var(--success, #3fb950)">{t("activeIn", { count: installations.length })}</Badge>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span role="status" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {sync.isPending
                  ? tp("syncing")
                  : lastSync
                    ? tp("lastSynced", { time: new Date(lastSync.synced_at).toLocaleTimeString() })
                    : null}
              </span>
              <Button icon="RefreshCw" onClick={() => sync.mutate()} disabled={sync.isPending}>
                {tp("refresh")}
              </Button>
              <Button onClick={() => setMode("update")}>{t("updateConfig")}</Button>
              <Button kind="primary" icon="Workflow" onClick={() => setMode("add")}>
                {t("addToCi")}
              </Button>
            </div>
          </div>
          {(lastSync?.warnings ?? []).map((w) => (
            <div key={w.repo} role="alert" style={{ fontSize: 13 }}>
              {w.reason}
            </div>
          ))}
          <InstallationsTable installations={installations} onAdd={() => setMode("add")} />
        </>
      )}
      <FailOnSelect agentId={agent.id} value={agent.ci_fail_on} />
      {(overview.data?.runs.length ?? 0) > 0 && (
        <>
          <SectionLabel>{t("historyTitle")}</SectionLabel>
          <CiRunsTable runs={overview.data!.runs} showAgent={false} />
        </>
      )}
    </div>
  );
}
