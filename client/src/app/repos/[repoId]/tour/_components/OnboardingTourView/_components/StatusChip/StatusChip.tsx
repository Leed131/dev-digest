/* StatusChip — tour status as icon + text (never colour alone). Ready tours
   also show model, tokens and cost; skeleton tours show the reason instead. */
"use client";

import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import type { OnboardingTour } from "@devdigest/shared";
import { formatUsd } from "@/lib/format-usd";
import { KNOWN_REASONS } from "../../constants";
import { s } from "./styles";

type ChipTour = Pick<OnboardingTour, "status" | "reason" | "model" | "tokens_in" | "tokens_out" | "cost_usd">;

export function StatusChip({ tour }: { tour: ChipTour }) {
  const t = useTranslations("onboarding.tour");
  const ready = tour.status === "ready";
  const StatusIcon = ready ? Icon.Sparkles : Icon.Info;

  let detail: string | null = null;
  if (ready) {
    detail = t("status.readyDetail", {
      model: tour.model ?? "—",
      tokens: (tour.tokens_in + tour.tokens_out).toLocaleString("en-US"),
      cost: tour.cost_usd == null ? t("status.costUnknown") : formatUsd(tour.cost_usd),
    });
  } else if (tour.reason) {
    const known = (KNOWN_REASONS as readonly string[]).includes(tour.reason);
    detail = t("status.reason", { reason: known ? t(`status.reasons.${tour.reason}`) : tour.reason });
  }

  return (
    <div style={s.wrap} role="status" aria-label={t("status.label")}>
      <span style={s.chip(ready)}>
        <StatusIcon size={13} aria-hidden />
        {t(`status.${tour.status}`)}
      </span>
      {detail && <span style={s.detail}>{detail}</span>}
    </div>
  );
}
