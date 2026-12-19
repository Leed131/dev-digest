"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, ErrorState, SelectInput, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { CiRunsTable } from "@/components/ci-runs-table";
import { useActiveRepo } from "@/lib/contexts/repoContext";
import { useAgents } from "@/lib/hooks/agents";
import { useCiLastSync, useCiRuns, useCiSyncOnMount } from "@/lib/hooks/ci-runs";

/** CI Runs page (AC-44–AC-48): pull-sync on open + Refresh, agent/repo filters. */
export function CiRunsView() {
  const t = useTranslations("ciRuns.page");
  const [agentId, setAgentId] = useState("");
  const [repo, setRepo] = useState("");
  const { data: agents = [] } = useAgents();
  const { repos } = useActiveRepo();
  const runs = useCiRuns({ ...(agentId ? { agent_id: agentId } : {}), ...(repo ? { repo } : {}) });
  const sync = useCiSyncOnMount();
  const { data: lastSync } = useCiLastSync();
  const list = runs.data ?? [];

  return (
    <AppShell crumb={[{ label: t("crumb") }]}>
      <div style={{ padding: 28, display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>{t("title")}</h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>{t("subtitle")}</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span role="status" style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {sync.isPending
                ? t("syncing")
                : lastSync
                  ? t("lastSynced", { time: new Date(lastSync.synced_at).toLocaleTimeString() })
                  : null}
            </span>
            <Button icon="RefreshCw" onClick={() => sync.mutate()} disabled={sync.isPending}>
              {t("refresh")}
            </Button>
          </div>
        </div>

        {(lastSync?.warnings ?? []).map((w) => (
          <div key={w.repo} role="alert" style={{ fontSize: 13, padding: "8px 12px", borderRadius: 8, background: "var(--bg-hover)" }}>
            {w.reason}
          </div>
        ))}

        <div style={{ display: "flex", gap: 10, maxWidth: 520 }}>
          <SelectInput
            value={agentId}
            onChange={setAgentId}
            mono={false}
            options={[{ value: "", label: t("allAgents") }, ...agents.map((a) => ({ value: a.id, label: a.name }))]}
          />
          <SelectInput
            value={repo}
            onChange={setRepo}
            options={[{ value: "", label: t("allRepos") }, ...repos.map((r) => ({ value: r.full_name, label: r.full_name }))]}
          />
        </div>

        {runs.isLoading ? (
          <Skeleton height={120} />
        ) : runs.isError ? (
          <ErrorState title={t("loadError")} onRetry={() => runs.refetch()} />
        ) : list.length > 0 ? (
          <CiRunsTable runs={list} />
        ) : (
          <div style={{ textAlign: "center", padding: "48px 0", display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{t("emptyTitle")}</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{t("emptyBody")}</div>
            <Link href="/agents" style={{ color: "var(--accent)", fontSize: 13 }}>
              {t("emptyCta")}
            </Link>
          </div>
        )}
      </div>
    </AppShell>
  );
}
