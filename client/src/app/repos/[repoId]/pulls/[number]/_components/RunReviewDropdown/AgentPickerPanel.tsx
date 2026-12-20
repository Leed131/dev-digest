/* AgentPickerPanel — the PR page's multi-select agent picker ("Pick agents to
   run"). Rendered only while the RunReviewDropdown is open, so its data hooks
   (estimates, router) never run for a closed trigger. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Checkbox, Icon } from "@devdigest/ui";
import type { Agent } from "@devdigest/shared";
import { useRunEstimates } from "../../../../../../../lib/hooks/multiAgent";
import { MAX_PICKED_AGENTS } from "./constants";
import { s } from "./styles";

export function AgentPickerPanel({
  agents,
  warnMerged,
  pending,
  onConfirm,
  onClose,
}: {
  agents: Agent[];
  warnMerged: boolean;
  pending: boolean;
  onConfirm: (agentIds: string[]) => void;
  onClose: () => void;
}) {
  const t = useTranslations("prReview");
  const router = useRouter();
  const { data: estimates } = useRunEstimates();
  const [selected, setSelected] = React.useState<string[]>(() =>
    agents.filter((a) => a.enabled).slice(0, MAX_PICKED_AGENTS).map((a) => a.id),
  );
  const firstRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    firstRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const byAgent = new Map((estimates?.estimates ?? []).map((e) => [e.agent_id, e]));
  const atCap = selected.length >= MAX_PICKED_AGENTS;
  const toggle = (id: string, on: boolean) =>
    setSelected((prev) =>
      on ? (prev.includes(id) || prev.length >= MAX_PICKED_AGENTS ? prev : [...prev, id]) : prev.filter((x) => x !== id),
    );

  const count = selected.length;
  const only = count === 1 ? agents.find((a) => a.id === selected[0]) : undefined;
  const label =
    count === 0
      ? t("runReview.selectAgent")
      : count === 1
        ? t("runReview.runOne", { name: only?.name ?? "" })
        : t("runReview.runMulti", { count });

  return (
    <div role="dialog" aria-label={t("runReview.pickAgents")} style={s.panel}>
      {warnMerged && (
        <div style={s.warning}>
          <Icon.AlertTriangle size={13} />
          <span>{t("runReview.mergedWarning")}</span>
        </div>
      )}
      <div style={s.heading}>{t("runReview.pickAgents")}</div>

      {agents.length === 0 ? (
        <button type="button" style={s.link} onClick={() => router.push("/agents")}>
          {t("runReview.noAgents")}
        </button>
      ) : (
        <div style={s.list} ref={firstRef}>
          {agents.map((a) => {
            const est = byAgent.get(a.id);
            const checked = selected.includes(a.id);
            return (
              <div key={a.id} style={s.row}>
                <Checkbox
                  checked={checked}
                  onChange={(v) => toggle(a.id, v)}
                  label={
                    <span style={s.agentLabel}>
                      <span style={s.agentName}>{a.name}</span>
                      <span style={s.agentHint}>
                        {a.enabled ? a.model : `${a.model} · ${t("runReview.disabledHint")}`}
                      </span>
                    </span>
                  }
                />
                <span style={s.duration}>
                  {est && est.avg_duration_ms != null
                    ? t("runReview.durationHint", { seconds: Math.round(est.avg_duration_ms / 1000) })
                    : t("runReview.noHistory")}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {atCap && <div style={s.cap}>{t("runReview.maxAgents", { max: MAX_PICKED_AGENTS })}</div>}

      <div style={s.footer}>
        <button type="button" style={s.link} onClick={() => router.push("/agents")}>
          {t("runReview.configureAgents")}
        </button>
        <Button
          kind="primary"
          size="sm"
          icon="Play"
          disabled={count === 0 || pending}
          loading={pending}
          onClick={() => onConfirm(selected)}
        >
          {label}
        </Button>
      </div>
    </div>
  );
}
