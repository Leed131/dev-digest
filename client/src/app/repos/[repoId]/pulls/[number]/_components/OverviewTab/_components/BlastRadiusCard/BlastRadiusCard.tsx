/* BlastRadiusCard — what this PR can break, read from the repo-intel index (no
   LLM call): stats row, one collapsible tree row per changed symbol that has
   callers, endpoints no group could claim, and an honest degraded badge with a
   Resync button. Shown on the Overview tab under the "Blast radius" label. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button } from "@devdigest/ui";
import { useBlastRadius } from "@/lib/hooks/blast";
import { useRepoIntelStatus, useResyncRepoIntel } from "@/lib/hooks/repo-intel";
import { BlastSymbolTree } from "./_components/BlastSymbolTree";
import { blastStats, degradedReason, symbolsWithoutCallers, unattributedEndpoints } from "./helpers";
import { s } from "./styles";

/** Stop waiting for a resync to land after this long. */
const RESYNC_WAIT_MS = 60_000;

interface BlastRadiusCardProps {
  prId: string;
  repoId: string;
  repoFullName: string | null;
  headSha: string | null;
}

export function BlastRadiusCard({ prId, repoId, repoFullName, headSha }: BlastRadiusCardProps) {
  const t = useTranslations("blast");
  const { data: blast, isLoading, isError, refetch } = useBlastRadius(prId);
  const resync = useResyncRepoIntel(repoId);
  const [polling, setPolling] = React.useState(false);
  const status = useRepoIntelStatus(repoId, polling);
  const baseline = React.useRef<string | undefined>(undefined);

  // Resync is async (202): the index state's `updatedAt` advancing is the signal
  // that it landed, then the blast data is read again.
  const updatedAt = status.data?.updatedAt;
  React.useEffect(() => {
    if (polling && updatedAt && updatedAt !== baseline.current) {
      setPolling(false);
      void refetch();
    }
  }, [polling, updatedAt, refetch]);
  React.useEffect(() => {
    if (!polling) return;
    const timer = setTimeout(() => setPolling(false), RESYNC_WAIT_MS);
    return () => clearTimeout(timer);
  }, [polling]);

  function onResync() {
    baseline.current = updatedAt;
    setPolling(true);
    resync.mutate();
  }

  if (isLoading) {
    return (
      <div style={s.card} data-testid="blast-card">
        <p style={s.muted}>{t("loading")}</p>
      </div>
    );
  }
  if (isError || !blast) {
    return (
      <div style={s.card} data-testid="blast-card">
        <p style={s.error}>{t("error")}</p>
      </div>
    );
  }

  const stats = blastStats(blast);
  const unattributed = unattributedEndpoints(blast);
  const noCallers = symbolsWithoutCallers(blast);
  const declOf = (name: string) => {
    const sym = blast.changed_symbols.find((c) => c.name === name);
    return sym ? `${sym.file} (${sym.kind})` : undefined;
  };
  const resyncing = resync.isPending || polling;

  return (
    <div style={s.card} data-testid="blast-card">
      <div style={s.stats}>
        {(["symbols", "callers", "endpoints", "crons"] as const).map((k) => (
          <div key={k} style={s.stat} data-testid={`blast-stat-${k}`}>
            <span style={s.statValue}>{stats[k]}</span>
            <span style={s.statLabel}>{t(`stat.${k}`)}</span>
          </div>
        ))}
      </div>

      {blast.degraded && (
        <div style={s.degraded}>
          <span data-testid="blast-degraded-badge">
            <Badge color="var(--warn)" bg="var(--warn-bg)" icon="AlertTriangle">
              {t("degraded.badge")}
            </Badge>
          </span>
          <span style={s.degradedReason} data-testid="blast-degraded-reason">
            {t(`degraded.reason.${degradedReason(blast)}`)}
          </span>
          <Button kind="secondary" size="sm" icon="RefreshCw" loading={resyncing} onClick={onResync} data-testid="blast-resync">
            {resyncing ? t("resyncing") : t("resync")}
          </Button>
        </div>
      )}

      {blast.downstream.length === 0 ? (
        <p style={s.muted} data-testid="blast-no-downstream">
          {t("noDownstream", { count: stats.symbols })}
        </p>
      ) : (
        <div style={s.tree}>
          {blast.downstream.map((d, i) => (
            <BlastSymbolTree
              key={d.symbol}
              item={d}
              declaration={declOf(d.symbol)}
              defaultOpen={i === 0}
              repoFullName={repoFullName}
              headSha={headSha}
            />
          ))}
        </div>
      )}

      {blast.downstream.length > 0 && noCallers.length > 0 && (
        <p style={s.muted} data-testid="blast-no-callers">
          {t("noCallers", { symbols: noCallers.join(", ") })}
        </p>
      )}

      {unattributed.length > 0 && (
        <div data-testid="blast-unattributed-endpoints">
          <div style={s.sectionLabel}>{t("unattributedEndpoints")}</div>
          <div style={s.chips}>
            {unattributed.map((e) => (
              <Badge key={e} mono>
                {e}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
