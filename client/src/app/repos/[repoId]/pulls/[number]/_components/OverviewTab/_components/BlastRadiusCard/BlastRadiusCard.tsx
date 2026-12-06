/* BlastRadiusCard — what this PR can break, read from the repo-intel index (no
   LLM call): one inline stats row with a Tree/Graph toggle and a full-screen graph button, a tree row per
   changed symbol that has callers (or the SVG graph), endpoints no group could
   claim, an honest degraded badge with a Resync button, and prior PRs. Shown on the Overview tab under the "Blast radius" label. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Icon } from "@devdigest/ui";
import { useBlastRadius } from "@/lib/hooks/blast";
import { useRepoIntelStatus, useResyncRepoIntel } from "@/lib/hooks/repo-intel";
import { BlastGraph } from "../BlastGraph";
import { BlastGraphFullscreen } from "../BlastGraphFullscreen";
import { BlastPriorPrs } from "../BlastPriorPrs";
import { BlastSymbolTree } from "../BlastSymbolTree";
import { blastStats, degradedReason, symbolsWithoutCallers, unattributedEndpoints } from "./helpers";
import { STAT_ICONS, STAT_TONES } from "./constants";
import { s } from "./styles";

/** Stop waiting for a resync to land after this long. */
const RESYNC_WAIT_MS = 60_000;

interface BlastRadiusCardProps {
  prId: string;
  repoId: string;
  repoFullName: string | null;
  headSha: string | null;
  /** Render without its own border/background when a parent panel draws the card. */
  bare?: boolean;
}

export function BlastRadiusCard({ prId, repoId, repoFullName, headSha, bare = false }: BlastRadiusCardProps) {
  const t = useTranslations("blast");
  const { data: blast, isLoading, isError, refetch } = useBlastRadius(prId);
  const resync = useResyncRepoIntel(repoId);
  const [polling, setPolling] = React.useState(false);
  const [view, setView] = React.useState<"tree" | "graph">("tree");
  const [fullscreen, setFullscreen] = React.useState(false);
  const closeFullscreen = React.useCallback(() => setFullscreen(false), []);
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
      <div style={bare ? s.bare : s.card} data-testid="blast-card">
        <p style={s.muted}>{t("loading")}</p>
      </div>
    );
  }
  if (isError || !blast) {
    return (
      <div style={bare ? s.bare : s.card} data-testid="blast-card">
        <p style={s.error}>{t("error")}</p>
      </div>
    );
  }

  const stats = blastStats(blast);
  const unattributed = unattributedEndpoints(blast);
  const noCallers = symbolsWithoutCallers(blast);
  const symOf = (name: string) => blast.changed_symbols.find((c) => c.name === name);
  const resyncing = resync.isPending || polling;
  const cardStyle = bare ? s.bare : s.card;

  return (
    <div style={cardStyle} data-testid="blast-card">
      <div style={s.stats}>
        {(["symbols", "callers", "endpoints", "crons"] as const).map((k) => {
          const StatIcon = Icon[STAT_ICONS[k]];
          const tone = stats[k] > 0 ? STAT_TONES[k] : null;
          return (
            <span key={k} style={s.stat} data-testid={`blast-stat-${k}`}>
              <span style={s.statIcon}>
                <StatIcon size={14} />
              </span>
              <span style={{ ...s.statValue, ...s.statTone(tone) }}>{stats[k]}</span>
              <span style={{ ...s.statLabel, ...s.statTone(tone) }}>{t(`stat.${k}`)}</span>
            </span>
          );
        })}
        <div style={s.toggle} role="group" aria-label={t("view.ariaLabel")} data-testid="blast-view-toggle">
          {(["tree", "graph"] as const).map((v) => (
            <button
              key={v}
              type="button"
              style={s.toggleBtn(view === v)}
              aria-pressed={view === v}
              onClick={() => setView(v)}
              data-testid={`blast-view-${v}`}
            >
              {t(`view.${v}`)}
            </button>
          ))}
        </div>
        {blast.downstream.length > 0 && (
          <button
            type="button"
            style={s.expandBtn}
            title={t("graph.expand")}
            aria-label={t("graph.expand")}
            onClick={() => setFullscreen(true)}
            data-testid="blast-graph-expand"
          >
            <Icon.Maximize2 size={14} />
          </button>
        )}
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
      ) : view === "graph" ? (
        <BlastGraph blast={blast} />
      ) : (
        <div style={s.tree}>
          {blast.downstream.map((d, i) => (
            <BlastSymbolTree
              key={d.symbol}
              item={d}
              declaration={symOf(d.symbol) ? `${symOf(d.symbol)!.file} (${symOf(d.symbol)!.kind})` : undefined}
              kind={symOf(d.symbol)?.kind}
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

      <BlastPriorPrs prId={prId} repoFullName={repoFullName} />

      {fullscreen && <BlastGraphFullscreen blast={blast} onClose={closeFullscreen} />}
    </div>
  );
}
