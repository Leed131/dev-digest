/* SmartDiffHeader — "N files · +A −D", the "review not run yet" hint and the
   Smart order / Original order segmented toggle. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { s } from "./styles";

export function SmartDiffHeader({
  files,
  additions,
  deletions,
  smart,
  smartAvailable,
  reviewed,
  onChange,
}: {
  files: number;
  additions: number;
  deletions: number;
  smart: boolean;
  /** False while the grouping is loading or failed (Original order only). */
  smartAvailable: boolean;
  /** False when no review exists yet. */
  reviewed: boolean;
  onChange: (smart: boolean) => void;
}) {
  const t = useTranslations("prReview");
  return (
    <div style={s.wrap}>
      <span className="mono tnum" style={s.totals}>
        {files} files · <span style={s.add}>+{additions}</span> <span style={s.del}>−{deletions}</span>
      </span>
      {!reviewed && <span style={s.empty}>{t("smartDiff.noReviewYet")}</span>}
      <span style={s.spacer} />
      <div style={s.toggle} role="group" aria-label={t("smartDiff.reviewerOrdered")}>
        <Button
          kind="ghost"
          size="sm"
          active={smart}
          disabled={!smartAvailable}
          aria-pressed={smart}
          onClick={() => onChange(true)}
        >
          {t("smartDiff.smartOrder")}
        </Button>
        <Button kind="ghost" size="sm" active={!smart} aria-pressed={!smart} onClick={() => onChange(false)}>
          {t("smartDiff.originalOrder")}
        </Button>
      </div>
    </div>
  );
}
