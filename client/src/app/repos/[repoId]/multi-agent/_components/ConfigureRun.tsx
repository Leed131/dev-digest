/* ConfigureRun — Multi-Agent Review "Configure run" step: pick an open PR and
   1–8 agents, see the estimate, run (ONE POST /pulls/:id/review {agentIds}) and
   jump to the results. Also lists the PR's recent multi-agent runs. Layout
   follows the design: centred column, one panel (step 1 PR, step 2 agents)
   with a footer run bar (estimate left, run button right). */
"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Checkbox, EmptyState, Icon, SelectInput, Skeleton } from "@devdigest/ui";
import { useAgents } from "@/lib/hooks/agents";
import { usePulls } from "@/lib/hooks/pulls";
import { useRunReview } from "@/lib/hooks/reviews";
import { usePrMultiAgentRuns, useRunEstimates } from "@/lib/hooks/multiAgent";
import { MAX_AGENTS } from "../constants";
import { estimateTotals, formatCost, runHref, toSeconds } from "../helpers";
import { s } from "../styles";

export function ConfigureRun({
  repoId,
  initialPrId,
  initialAgentIds,
  backHref,
}: {
  repoId: string;
  initialPrId: string | null;
  initialAgentIds: string[];
  /** Results URL to return to (shown when the repo already has multi-agent runs). */
  backHref?: string | null;
}) {
  const t = useTranslations("multiAgent");
  const router = useRouter();
  const { data: pulls, isLoading: pullsLoading } = usePulls(repoId);
  const { data: agents, isLoading: agentsLoading } = useAgents();
  const { data: estimates } = useRunEstimates();
  const run = useRunReview();

  const openPrs = (pulls ?? []).filter((p) => p.id && p.status !== "merged" && p.status !== "closed");
  const [rawPrId, setPrId] = React.useState<string>(initialPrId ?? "");
  // A preselected PR (?pr= / latest run's) that is no longer open is ignored.
  const prId = !pulls || openPrs.some((p) => p.id === rawPrId) ? rawPrId : "";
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
        router.push(runHref(repoId, res.multi_agent_run_id));
      }
    } catch {
      // The global MutationCache already toasts the API error; keep an inline hint too.
      setRunError(true);
    }
  };

  const runLabel = count === 0 ? t("configure.selectAgent") : count === 1 ? t("configure.runOne") : t("configure.runMulti", { count });
  const allOn = allAgents.length > 0 && selected.length === Math.min(allAgents.length, MAX_AGENTS);

  return (
    <div style={s.configPage}>
      <div style={s.spread}>
        <div>
          <h1 style={s.configH1}>{t("configure.heading")}</h1>
          <p style={s.configSub}>{t("configure.subtitle")}</p>
        </div>
        {backHref && (
          <Button size="sm" kind="ghost" icon="ChevronLeft" onClick={() => router.push(backHref)}>
            {t("configure.backToResults")}
          </Button>
        )}
      </div>

      <div style={s.panel}>
        <div style={s.panelBody}>
          {/* Step 1 — pull request */}
          <div style={s.step}>
            <div style={s.stepHead}>
              <span style={s.stepNum}>1</span>
              <span style={s.stepTitle}>{t("configure.pullRequest")}</span>
            </div>
            <div style={s.stepBody}>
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
                    ...openPrs.map((p) => ({ value: p.id as string, label: `#${p.number} · ${p.title}` })),
                  ]}
                />
              )}
            </div>
          </div>

          {/* Step 2 — agents */}
          <div style={s.step}>
            <div style={s.stepHead}>
              <span style={{ ...s.stepNum, ...(prId ? {} : s.stepNumOff) }}>2</span>
              <span style={{ ...s.stepTitle, ...(prId ? {} : { color: "var(--text-muted)" }) }}>
                {t("configure.agents")}
              </span>
              {prId && allAgents.length > 0 && (
                <button
                  type="button"
                  style={{ ...s.linkBtn, marginLeft: "auto" }}
                  onClick={() => setSelected(allOn ? [] : allAgents.slice(0, MAX_AGENTS).map((a) => a.id))}
                >
                  {allOn ? t("configure.clearAll") : t("configure.selectAll")}
                </button>
              )}
            </div>
            <div style={s.stepBody}>
              {!prId ? (
                <div style={s.emptyPick}>
                  <Icon.GitPullRequest size={21} style={{ color: "var(--text-muted)" }} />
                  <span style={s.emptyTitle}>{t("configure.pickPrFirst")}</span>
                  <p style={s.emptyBody}>{t("configure.pickPrFirstBody")}</p>
                </div>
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
                <>
                  <div style={s.agentList}>
                    {allAgents.map((a) => {
                      const on = selected.includes(a.id);
                      const est = byAgent.get(a.id);
                      const hint =
                        est && est.avg_duration_ms != null
                          ? est.avg_cost_usd != null
                            ? t("configure.hint", { seconds: toSeconds(est.avg_duration_ms), cost: formatCost(est.avg_cost_usd) })
                            : t("configure.hintNoCost", { seconds: toSeconds(est.avg_duration_ms) })
                          : t("configure.noHistory");
                      return (
                        <div key={a.id} style={{ ...s.agentPick, ...(on ? s.agentPickOn : {}) }}>
                          <div style={s.agentMain}>
                            <Checkbox
                              checked={on}
                              onChange={(v) => toggle(a.id, v)}
                              label={<span style={s.agentName}>{a.name}</span>}
                            />
                            {a.description && <span style={{ ...s.agentDesc, marginLeft: 26 }}>{a.description}</span>}
                            <span style={{ ...s.mono, marginLeft: 26 }}>{a.model}</span>
                          </div>
                          <span style={s.agentHint}>{hint}</span>
                        </div>
                      );
                    })}
                  </div>
                  {count >= MAX_AGENTS && <span style={s.muted}>{t("configure.maxAgents", { max: MAX_AGENTS })}</span>}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Run bar — estimate on the left, run button on the right */}
        <div style={s.footer}>
          <span style={s.estimate} aria-live="polite">
            {prId && count > 0
              ? totals
                ? `${t("configure.estimate", { seconds: totals.seconds, cost: formatCost(totals.cost) })}${
                    totals.withoutHistory > 0 ? ` ${t("configure.withoutHistory", { count: totals.withoutHistory })}` : ""
                  }`
                : t("configure.noEstimate")
              : ""}
          </span>
          <Button
            kind="primary"
            icon="Users"
            disabled={!prId || count === 0 || run.isPending}
            loading={run.isPending}
            onClick={() => void start()}
          >
            {runLabel}
          </Button>
        </div>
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
                <Link href={runHref(repoId, r.id)} style={s.recentLink}>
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
