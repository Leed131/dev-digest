/* TabsView — one tab per agent (name + score). The selected agent shows a
   summary card and its full finding cards (the PR page's FindingCard, imported
   in place), with Accept / Dismiss through the existing finding-action API. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Card, Tabs } from "@devdigest/ui";
import type { AgentColumn, FindingActionKind } from "@devdigest/shared";
import { useFindingAction } from "@/lib/hooks/reviews";
import { FindingCard } from "@/app/repos/[repoId]/pulls/[number]/_components/FindingCard";
import { formatCost, toSeconds } from "../helpers";
import { s } from "../styles";
import { LearnEvalHooks } from "./LearnEvalHooks";

export function TabsView({
  multiRunId,
  prId,
  columns,
  onViewTrace,
}: {
  multiRunId: string;
  prId: string;
  columns: AgentColumn[];
  onViewTrace: (runId: string) => void;
}) {
  const t = useTranslations("multiAgent");
  const qc = useQueryClient();
  const action = useFindingAction();
  const [selected, setSelected] = React.useState<string>(columns[0]?.run_id ?? "");
  const column = columns.find((c) => c.run_id === selected) ?? columns[0];
  if (!column) return null;

  const onAction = (findingId: string, kind: FindingActionKind, reply?: string) =>
    action.mutate(
      { findingId, action: kind, prId, ...(reply ? { reply } : {}) },
      { onSuccess: () => qc.invalidateQueries({ queryKey: ["multi-agent-run", multiRunId] }) },
    );

  return (
    <div>
      <Tabs
        pad="0"
        value={column.run_id}
        onChange={setSelected}
        tabs={columns.map((c) => ({
          key: c.run_id,
          label: c.score != null ? `${c.agent_name} · ${c.score}` : c.agent_name,
        }))}
      />
      <div style={s.tabBody}>
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={s.spread}>
              <span style={s.h2}>
                {t("tabs.summary")}
                {column.score != null ? ` · ${t("column.score", { score: column.score })}` : ""}
              </span>
              <Button size="sm" kind="ghost" icon="Activity" onClick={() => onViewTrace(column.run_id)}>
                {t("column.viewTrace")}
              </Button>
            </div>
            {column.duration_ms != null && (
              <span style={s.muted}>
                {t("column.durationCost", {
                  seconds: toSeconds(column.duration_ms),
                  cost: column.cost_usd != null ? `$${formatCost(column.cost_usd)}` : t("results.costUnknown"),
                })}
              </span>
            )}
            {column.status === "failed" ? (
              <div style={s.error}>{column.error ?? t("column.unknownError")}</div>
            ) : (
              <div style={s.summary}>{column.summary ?? t("tabs.noSummary")}</div>
            )}
          </div>
        </Card>
        {column.findings.length === 0 && column.status !== "failed" && (
          <span style={s.muted}>{t("column.noFindings")}</span>
        )}
        {column.findings.map((f) => (
          <div key={f.id}>
            <FindingCard
              f={f}
              defaultExpanded
              pending={action.isPending && action.variables?.findingId === f.id}
              onAction={(kind, reply) => onAction(f.id, kind, reply)}
            />
            <LearnEvalHooks />
          </div>
        ))}
      </div>
    </div>
  );
}
