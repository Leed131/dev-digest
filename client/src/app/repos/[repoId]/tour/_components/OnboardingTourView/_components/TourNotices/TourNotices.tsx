/* TourNotices — status chip plus honest caveats: stale tour, "top N of M files",
   unavailable hotness, regeneration in progress and regeneration errors. */
"use client";

import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import type { OnboardingTour } from "@devdigest/shared";
import { StatusChip } from "../StatusChip";
import { s } from "./styles";

export function TourNotices({
  tour,
  regenerating,
  error,
}: {
  tour: OnboardingTour;
  regenerating: boolean;
  error: string | null;
}) {
  const t = useTranslations("onboarding.tour");
  const partial = tour.files_total > 0 && tour.files_considered < tour.files_total;
  return (
    <div style={s.wrap} aria-label={t("noticesLabel")}>
      <StatusChip tour={tour} />
      {partial && (
        <div style={s.note}>{t("basedOn", { considered: tour.files_considered, total: tour.files_total })}</div>
      )}
      {!tour.hotness_available && <div style={s.note}>{t("hotnessUnavailable")}</div>}
      {tour.is_stale && (
        <div style={s.banner} role="status">
          <Icon.AlertTriangle size={14} aria-hidden />
          {t("stale")}
        </div>
      )}
      {regenerating && (
        <div style={s.banner} role="status">
          <Icon.RefreshCw size={14} style={s.spin} aria-hidden />
          {t("generating")}
        </div>
      )}
      {error && (
        <div style={{ ...s.banner, ...s.error }} role="alert">
          {t("generateError", { message: error })}
        </div>
      )}
    </div>
  );
}
