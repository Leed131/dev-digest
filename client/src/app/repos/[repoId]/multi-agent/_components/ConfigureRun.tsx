/* ConfigureRun — Multi-Agent Review "Configure run" step: pick an open PR and
   1–8 agents, see the estimate, run (ONE POST /pulls/:id/review {agentIds}) and
   jump to the results. Also lists the PR's recent multi-agent runs. */
"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Card, Checkbox, EmptyState, SelectInput, Skeleton } from "@devdigest/ui";
import { useAgents } from "@/lib/hooks/agents";
import { usePulls } from "@/lib/hooks/pulls";
import { useRunReview } from "@/lib/hooks/reviews";
import { usePrMultiAgentRuns, useRunEstimates } from "@/lib/hooks/multiAgent";
import { MAX_AGENTS } from "../constants";
import { estimateTotals, formatCost, toSeconds } from "../helpers";
import { s } from "../styles";

export function ConfigureRun({
  repoId,
  initialPrId,
  initialAgentIds,
}: {
  repoId: string;
  initialPrId: string | null;
  initialAgentIds: string[];
}) {
  const t = useTranslations("multiAgent");
  const router = useRouter();
  const { data: pulls, isLoading: pullsLoading } = usePulls(repoId);
  const { data: agents, isLoading: agentsLoading } = useAgents();
  const { data: estimates } = useRunEstimates();
  const run = useRunReview();

  const openPrs = (pulls ?? []).filter((p) => p.id && p.status !== "merged" && p.status !== "closed");
  const [prId, setPrId] = React.useState<string>(initialPrId ?? "");
  const [selected, setSelected] = React.useState<string[]>(initialAgentIds.slice(0, MAX_AGENTS));
  const [runError, setRunError] = React.useState(false);
  const { data: recent } = usePrMultiAgentRuns(prId || null);

  const allAgents = agents ?? [];
  const estList = estimates?.estimates ?? [];
  const byAgent = new Map(estList.map((e) => [e.agent_id, e]));
  const totals = estimateTotals(selected, estList);
  const count = selected.length;

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) =>
      on ? (prev.includes(id) || prev.length >= MAX_AGENTS ? prev : [...prev, id]) : prev.filter((x) => x !== id),
    );

  const start = async () => {
    if (!prId || count === 0) return;
    setRunError(false);
    try {
      const res = await run.mutateAsync({ prId, agentIds: selected });
      if (res.multi_agent_run_id) {
        router.push(`/repos/${repoId}/multi-agent?run=${encodeURIComponent(res.multi_agent_run_id)}`);
      }
    } catch {
      // The global MutationCache already toasts the API error; keep an inline hint too.
      setRunError(true);
    }
  };

  const runLabel = count === 0 ? t("configure.selectAgent") : count === 1 ? t("configure.runOne") : t("configure.runMulti", { count });

  return (
    <div style={s.page}>
      <h1 style={s.h1}>{t("configure.heading")}</h1>

      <Card>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={s.label}>{t("configure.pullRequest")}</span>
          {pullsLoading ? (
            <Skeleton height={40} />
          ) : openPrs.length === 0 ? (
            <span style={s.muted}>{t("configure.noOpenPrs")}</span>
          ) : (
            <SelectInput
              mono={false}
              value={prId}
              onChange={setPrId}
              options={[
                { value: "", label: t("configure.selectPr") },
                ...openPrs.map((p) => ({ value: p.id as string, label: `#${p.number} ${p.title}` })),
              ]}
            />
          )}
        </div>
      </Card>

      {!prId ? (
        <EmptyState icon="GitPullRequest" title={t("configure.pickPrFirst")} body={t("configure.pickPrFirstBody")} />
      ) : agentsLoading ? (
        <Skeleton height={120} />
      ) : allAgents.length === 0 ? (
        <EmptyState
          icon="Cpu"
          title={t("configure.noAgents")}
          body={t("configure.noAgentsBody")}
          cta={t("configure.goToAgents")}
          onCta={() => router.push("/agents")}
        />
      ) : (
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={s.spread}>
            <span style={s.label}>{t("configure.agents")}</span>
            <div style={s.row}>
              <button
                type="button"
                style={s.linkBtn}
                onClick={() => setSelected(allAgents.slice(0, MAX_AGENTS).map((a) => a.id))}
              >
                {t("configure.selectAll")}
              </button>
              <button type="button" style={s.linkBtn} onClick={() => setSelected([])}>
                {t("configure.clearAll")}
              </button>
            </div>
          </div>
          <div style={s.agentGrid}>
            {allAgents.map((a) => {
              const est = byAgent.get(a.id);
              const hint =
                est && est.avg_duration_ms != null
                  ? est.avg_cost_usd != null
                    ? t("configure.hint", { seconds: toSeconds(est.avg_duration_ms), cost: formatCost(est.avg_cost_usd) })
                    : t("configure.hintNoCost", { seconds: toSeconds(est.avg_duration_ms) })
                  : t("configure.noHistory");
              return (
                <Card key={a.id}>
                  <div style={s.agentCard}>
                    <Checkbox
                      checked={selected.includes(a.id)}
                      onChange={(v) => toggle(a.id, v)}
                      label={<span style={s.h2}>{a.name}</span>}
                    />
                    {a.description && <span style={s.agentDesc}>{a.description}</span>}
                    <span style={s.mono}>{a.model}</span>
                    <span style={s.muted}>{hint}</span>
                  </div>
                </Card>
              );
            })}
          </div>
          {count >= MAX_AGENTS && <span style={s.muted}>{t("configure.maxAgents", { max: MAX_AGENTS })}</span>}
        </section>
      )}

      <div style={s.spread}>
        <span style={s.muted} aria-live="polite">
          {count > 0 &&
            (totals
              ? `${t("configure.estimate", { seconds: totals.seconds, cost: formatCost(totals.cost) })}${
                  totals.withoutHistory > 0 ? ` ${t("configure.withoutHistory", { count: totals.withoutHistory })}` : ""
                }`
              : t("configure.noEstimate"))}
        </span>
        <Button
          kind="primary"
          icon="Play"
          disabled={!prId || count === 0 || run.isPending}
          loading={run.isPending}
          onClick={() => void start()}
        >
          {runLabel}
        </Button>
      </div>
      {runError && (
        <span role="alert" style={s.error}>
          {t("configure.runFailed")}
        </span>
      )}

      {prId && (recent?.length ?? 0) > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h2 style={s.h2}>{t("configure.recent")}</h2>
          <ul style={s.recentList}>
            {(recent ?? []).map((r) => (
              <li key={r.id}>
                <Link href={`/repos/${repoId}/multi-agent?run=${encodeURIComponent(r.id)}`} style={s.recentLink}>
                  {t("configure.recentItem", { time: new Date(r.ran_at).toLocaleString(), count: r.agent_count })}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
