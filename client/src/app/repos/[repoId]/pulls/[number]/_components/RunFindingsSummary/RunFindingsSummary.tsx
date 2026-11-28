"use client";

/* RunFindingsSummary — the findings part of a Timeline run row: severity icons
   with counts and a hover list of the run's findings (shared FindingsSummary).
   Clicking an icon or a finding jumps to the run's review below. */

import React from "react";
import { useTranslations } from "next-intl";
import type { FindingRecord } from "@devdigest/shared";
import { FindingsSummary, severityCounts } from "@/components/findings-summary";

export function RunFindingsSummary({
  findings,
  onOpen,
}: {
  findings: FindingRecord[];
  /** Jump to this run's review (icon or finding click). */
  onOpen?: () => void;
}) {
  const t = useTranslations("prReview");
  const counts = React.useMemo(() => severityCounts(findings), [findings]);
  return (
    <FindingsSummary
      counts={counts}
      findings={findings}
      heading={t("runStatus.findingsInRun", { count: findings.length })}
      onOpen={onOpen}
    />
  );
}
