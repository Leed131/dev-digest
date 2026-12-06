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
  // N of the INDEXED files (the ranking runs over the index), so the caption
  // agrees with the header's "index of X files"; fall back to the tree size
  // when nothing is indexed.
  const pool = tour.files_indexed > 0 ? tour.files_indexed : tour.files_total;
  const partial = pool > 0 && tour.files_considered < pool;
  return (
    <div style={s.wrap} aria-label={t("noticesLabel")}>
      <StatusChip tour={tour} />
      {partial && (
        <div style={s.note}>{t("basedOn", { considered: tour.files_considered, total: pool.toLocaleString("en-US") })}</div>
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
