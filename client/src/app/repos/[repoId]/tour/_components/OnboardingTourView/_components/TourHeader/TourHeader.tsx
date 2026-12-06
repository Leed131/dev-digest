/* TourHeader — "Onboarding for <repo>", the meta line and the Regenerate /
   Share link actions. The shared (read-only) view hides Regenerate. */
"use client";

import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { OnboardingTour } from "@devdigest/shared";
import { relativeTime, repoShortName } from "../../helpers";
import { s } from "./styles";

export function TourHeader({
  tour,
  shared,
  regenerating,
  linkCopied,
  onRegenerate,
  onShare,
}: {
  tour: OnboardingTour;
  shared: boolean;
  regenerating: boolean;
  linkCopied: boolean;
  onRegenerate: () => void;
  onShare: () => void;
}) {
  const t = useTranslations("onboarding.tour");
  return (
    <header style={s.row}>
      <div>
        <h1 style={s.title}>
          {t.rich("heading", {
            name: repoShortName(tour.repo_full_name),
            repo: (c) => <span style={s.repo}>{c}</span>,
          })}
        </h1>
        <p style={s.meta}>
          {tour.files_total > tour.files_indexed
            ? t("metaOfTotal", {
                files: tour.files_indexed.toLocaleString("en-US"),
                total: tour.files_total.toLocaleString("en-US"),
                when: relativeTime(tour.generated_at),
              })
            : t("meta", { files: tour.files_indexed.toLocaleString("en-US"), when: relativeTime(tour.generated_at) })}
        </p>
      </div>
      <div style={s.actions}>
        {!shared && (
          <Button icon="RefreshCw" loading={regenerating} disabled={regenerating} onClick={onRegenerate}>
            {regenerating ? t("regenerating") : t("regenerate")}
          </Button>
        )}
        <Button icon={linkCopied ? "Check" : "Link"} onClick={onShare}>
          {linkCopied ? t("linkCopied") : t("shareLink")}
        </Button>
      </div>
    </header>
  );
}
