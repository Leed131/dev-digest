/* RunReviewDropdown — ported from components2.jsx.
   "Run all enabled agents" → one POST /pulls/:id/review {all:true}.
   "Pick agents to run" → check any agents, then "Run N agents" sends one
   POST /pulls/:id/review {agentId} per selected agent, in parallel.
   The resulting runIds go up so the parent can stream SSE live status. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Dropdown, type DropdownItemDef } from "@devdigest/ui";
import { useAgents } from "../../../../../../../lib/hooks/agents";
import { usePrReviews, useRunReview } from "../../../../../../../lib/hooks/reviews";
import { formatUsd } from "../../../../../../../lib/format-usd";
import { DROPDOWN_WIDTH } from "./constants";
import { avgCostByAgent, estimateSelectionCost, toggleId } from "./helpers";

export function RunReviewDropdown({
  prId,
  size = "sm",
  kind = "primary",
  warnMerged = false,
  onRunStart,
  onRunsStarted,
  onRunSettled,
}: {
  prId: string;
  size?: "sm" | "md" | "lg";
  kind?: "primary" | "secondary";
  /** PR is already merged/closed — dim the trigger and warn, but still allow. */
  warnMerged?: boolean;
  /** Fired the moment a run is kicked off (before it completes). */
  onRunStart?: () => void;
  onRunsStarted?: (runIds: string[]) => void;
  /** Fired when the run request settles (success or error). */
  onRunSettled?: () => void;
}) {
  const t = useTranslations("prReview");
  const router = useRouter();
  const { data: agents } = useAgents();
  const run = useRunReview();
  const { data: reviews } = usePrReviews(prId);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [multiPending, setMultiPending] = React.useState(false);
  const all = agents ?? [];
  const hasEnabled = all.some((a) => a.enabled);
  const avgCost = React.useMemo(() => avgCostByAgent(reviews ?? []), [reviews]);
  const pending = run.isPending || multiPending;

  const kickAll = async () => {
    onRunStart?.();
    try {
      const res = await run.mutateAsync({ prId, all: true });
      onRunsStarted?.(res.runs.map((r) => r.run_id));
    } finally {
      onRunSettled?.();
    }
  };

  // One request per selected agent, in parallel; a failed agent does not hide
  // the runs of the others.
  const kickSelected = async () => {
    const ids = selected;
    if (!ids.length) return;
    setSelected([]);
    setMultiPending(true);
    onRunStart?.();
    try {
      const results = await Promise.allSettled(ids.map((agentId) => run.mutateAsync({ prId, agentId })));
      const runIds = results.flatMap((r) => (r.status === "fulfilled" ? r.value.runs.map((x) => x.run_id) : []));
      if (runIds.length) onRunsStarted?.(runIds);
    } finally {
      setMultiPending(false);
      onRunSettled?.();
    }
  };

  // Every agent is listed (not just enabled), so any agent can be picked
  // regardless of its enabled flag. "Run all" still targets only enabled agents.
  const agentItems: DropdownItemDef[] = all.length
    ? all.map((a) => {
        const est = avgCost.get(a.id);
        return {
          label: a.name,
          checked: selected.includes(a.id),
          keepOpen: true,
          // Estimated cost from this PR's past runs of the agent, else its model.
          hint: [est != null ? `~${formatUsd(est)}` : a.model, a.enabled ? null : t("runReview.disabled")]
            .filter(Boolean)
            .join(" · "),
          onClick: () => setSelected((cur) => toggleId(cur, a.id)),
        };
      })
    : [{ label: "No agents yet — create one", icon: "Plus", muted: true, onClick: () => router.push("/agents") }];

  const allSelected = all.length > 0 && selected.length === all.length;
  const selectionCost = estimateSelectionCost(selected, avgCost);

  const items: DropdownItemDef[] = [
    // Merged/closed PRs can still be reviewed (informational only); lead with a
    // muted, non-actionable warning so the intent is clear.
    ...(warnMerged
      ? [
          { label: t("runReview.mergedWarning"), icon: "AlertTriangle" as const, muted: true },
          { divider: true } as DropdownItemDef,
        ]
      : []),
    {
      label: t("runReview.runAll"),
      icon: "Play",
      ...(hasEnabled ? {} : { muted: true }),
      onClick: () => void kickAll(),
    },
    { divider: true },
    { heading: true, label: t("runReview.pickAgents") },
    ...(all.length
      ? [
          {
            label: t("runReview.selectAll"),
            checked: allSelected,
            keepOpen: true,
            muted: true,
            onClick: () => setSelected(allSelected ? [] : all.map((a) => a.id)),
          } as DropdownItemDef,
        ]
      : []),
    ...agentItems,
    ...(all.length
      ? [
          {
            label: t("runReview.runSelected", { count: selected.length }),
            icon: "Play" as const,
            hint: selectionCost != null ? `~${formatUsd(selectionCost)}` : undefined,
            disabled: selected.length === 0,
            onClick: () => void kickSelected(),
          } as DropdownItemDef,
        ]
      : []),
    { divider: true },
    { label: t("runReview.configureAgents"), icon: "Settings", muted: true, onClick: () => router.push("/agents") },
  ];

  return (
    <Dropdown
      width={DROPDOWN_WIDTH}
      align="right"
      items={items}
      trigger={
        <span
          title={warnMerged ? t("runReview.mergedTooltip") : undefined}
          style={warnMerged ? { opacity: 0.6 } : undefined}
        >
          <Button kind={kind} size={size} iconRight="ChevronDown" icon="Sparkles" loading={pending}>
            {pending ? t("runReview.running") : t("runReview.runReview")}
          </Button>
        </span>
      }
    />
  );
}
