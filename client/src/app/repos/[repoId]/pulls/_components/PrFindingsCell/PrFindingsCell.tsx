"use client";

/* PrFindingsCell — FINDINGS column of the PR list: severity icons with the
   non-dismissed finding counts of all runs on the PR (from the list endpoint).
   Hovering loads the PR's reviews once and lists those findings; clicking an
   icon or a finding opens the PR's Agent runs tab. "—" until there are findings. */

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FindingsSummary, hasSeverityCounts } from "@/components/findings-summary";
import { usePrReviews } from "@/lib/hooks/reviews";

export function PrFindingsCell({
  prId,
  counts,
  href,
}: {
  prId: string | null | undefined;
  counts: Record<string, number> | null | undefined;
  /** PR page link (Agent runs tab). */
  href: string;
}) {
  const t = useTranslations("prReview");
  const router = useRouter();
  const [wanted, setWanted] = React.useState(false);
  const { data: reviews } = usePrReviews(wanted ? prId : null);
  const findings = React.useMemo(
    () => reviews?.flatMap((r) => r.findings.filter((f) => !f.dismissed_at)),
    [reviews],
  );

  if (!hasSeverityCounts(counts)) return <span style={{ color: "var(--text-muted)" }}>—</span>;
  const total = Object.values(counts!).reduce((a, b) => a + b, 0);
  return (
    <FindingsSummary
      counts={counts!}
      findings={findings}
      heading={t("list.findingsOnPr", { count: total })}
      onHover={() => setWanted(true)}
      onOpen={() => router.push(href)}
    />
  );
}
