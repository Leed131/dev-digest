/* SmartDiffHeader — the Files changed tab header, laid out as in the design:
   line 1 "REVIEWER-ORDERED DIFF"; line 2 "N files · +A −D" (+ a subtle
   "review not run yet" hint) on the left, optional actions (comments toggle)
   and the Smart order / Original order segmented toggle on the right. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Icon } from "@devdigest/ui";
import { s } from "./styles";

export function SmartDiffHeader({
  files,
  additions,
  deletions,
  smart,
  smartAvailable,
  reviewed,
  onChange,
  actions,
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
  /** Extra controls rendered left of the order toggle. */
  actions?: React.ReactNode;
}) {
  const t = useTranslations("prReview");
  return (
    <div style={s.wrap}>
      <span style={s.label}>
        <Icon.Code size={13} />
        {t("smartDiff.reviewerOrdered")}
      </span>
      <div style={s.row}>
        <span className="mono tnum" style={s.totals}>
          {t.rich("smartDiff.totals", {
            files,
            additions,
            deletions,
            add: (chunks) => <span style={s.add}>{chunks}</span>,
            del: (chunks) => <span style={s.del}>{chunks}</span>,
          })}
        </span>
        {!reviewed && <span style={s.empty}>{t("smartDiff.noReviewYet")}</span>}
        <span style={s.spacer} />
        {actions}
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
    </div>
  );
}
