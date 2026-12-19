/* RunReviewDropdown — the PR page's "Run Review" trigger. Opens a multi-select
   agent picker (AgentPickerPanel); confirming sends ONE POST /pulls/:id/review
   {agentIds} and hands the resulting runIds up so the parent streams SSE live
   status. A ≥2-agent run also shows a "Compare in Multi-Agent Review" link. */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { useAgents } from "../../../../../../../lib/hooks/agents";
import { useRunReview } from "../../../../../../../lib/hooks/reviews";
import { AgentPickerPanel } from "./AgentPickerPanel";
import { s } from "./styles";

export function RunReviewDropdown({
  prId,
  repoId,
  size = "sm",
  kind = "primary",
  warnMerged = false,
  onRunStart,
  onRunsStarted,
  onRunSettled,
}: {
  prId: string;
  /** Active repo id — enables the "Compare in Multi-Agent Review" link. */
  repoId?: string;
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
  const { data: agents } = useAgents();
  const run = useRunReview();
  const [open, setOpen] = React.useState(false);
  const [compareId, setCompareId] = React.useState<string | null>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const close = React.useCallback(() => setOpen(false), []);

  // Close on outside click.
  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const confirm = async (agentIds: string[]) => {
    setOpen(false);
    setCompareId(null);
    onRunStart?.();
    try {
      const res = await run.mutateAsync({ prId, agentIds });
      onRunsStarted?.(res.runs.map((r) => r.run_id));
      if (res.multi_agent_run_id && agentIds.length >= 2) setCompareId(res.multi_agent_run_id);
    } catch {
      // Swallow: the global MutationCache already surfaces the error as a toast;
      // rethrowing here would only produce an unhandled promise rejection.
    } finally {
      onRunSettled?.();
    }
  };

  return (
    <div ref={rootRef} style={s.root}>
      {compareId && repoId && (
        <Link href={`/repos/${repoId}/multi-agent?run=${encodeURIComponent(compareId)}`} style={s.compare}>
          {t("runReview.compare")}
        </Link>
      )}
      <span
        title={warnMerged ? t("runReview.mergedTooltip") : undefined}
        style={warnMerged ? { opacity: 0.6 } : undefined}
      >
        <Button
          kind={kind}
          size={size}
          iconRight="ChevronDown"
          icon="Sparkles"
          loading={run.isPending}
          disabled={run.isPending}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {run.isPending ? t("runReview.running") : t("runReview.runReview")}
        </Button>
      </span>
      {open && (
        <AgentPickerPanel
          agents={agents ?? []}
          warnMerged={warnMerged}
          pending={run.isPending}
          onConfirm={confirm}
          onClose={close}
        />
      )}
    </div>
  );
}
