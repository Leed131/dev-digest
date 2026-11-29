"use client";

/* RunFindingsSummary — the findings part of a Timeline run row: severity icons
   with counts and a hover list of the run's findings (shared FindingsSummary).
   Clicking a finding jumps to that finding in the run's review below. */

import React from "react";
import { useTranslations } from "next-intl";
import type { FindingRecord } from "@devdigest/shared";
import { FindingsSummary, severityCounts } from "@/components/findings-summary";

export function RunFindingsSummary({
  findings,
  onOpen,
}: {
  findings: FindingRecord[];
  /** Jump to this run's review, opening the clicked finding. */
  onOpen?: (findingId: string) => void;
}) {
  const t = useTranslations("prReview");
  const counts = React.useMemo(() => severityCounts(findings), [findings]);
  return (
    <FindingsSummary
      counts={counts}
      findings={findings}
      heading={t("runStatus.findingsInRun", { count: findings.length })}
      onOpen={onOpen ? (f) => onOpen(f.id) : undefined}
    />
  );
}
