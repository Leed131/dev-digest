/* PrBriefCard — the "PR brief" on the Overview tab: risk badge, a one-line
   headline and a short explanation, a refresh button and the review status
   with Run Review. Built from data the app already has (no extra model call):
   - risk: the latest review per agent (CRITICAL → high, WARNING → medium);
   - headline: the first sentence of the PR intent summary, else the PR title;
   - explanation: the newest review summary, else the Smart Diff role counts
     (clamped to two lines; the full text is in the tooltip).
   Refresh re-detects the intent (the only model call, and only on click). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, IconBtn } from "@devdigest/ui";
import type { PrDetail, ReviewRecord } from "@devdigest/shared";
import { usePrIntent, useDetectIntent } from "@/lib/hooks/intent";
import { useSmartDiff } from "@/lib/hooks/reviews";
import { RunReviewDropdown } from "../../../RunReviewDropdown";
import { latestFindings } from "../../../DiffTab/helpers";
import { firstSentence, latestSummary, riskFromFindings, roleCounts } from "./helpers";
import { RISK_COLORS } from "./constants";
import { s } from "./styles";

export function PrBriefCard({
  prId,
  pr,
  reviews,
  onRunStart,
}: {
  prId: string;
  pr: Pick<PrDetail, "title" | "status" | "files">;
  reviews: ReviewRecord[];
  onRunStart?: () => void;
}) {
  const t = useTranslations("prReview");
  const { data: intent } = usePrIntent(prId);
  const detect = useDetectIntent(prId);
  const { data: smart } = useSmartDiff(prId);

  const reviewed = reviews.length > 0;
  const findings = React.useMemo(() => latestFindings(reviews), [reviews]);
  const risk = riskFromFindings(reviewed, findings);
  const active = findings.filter((f) => !f.dismissed_at).length;

  const additions = pr.files.reduce((n, f) => n + (f.additions ?? 0), 0);
  const deletions = pr.files.reduce((n, f) => n + (f.deletions ?? 0), 0);
  const roles = roleCounts(smart)
    .map((r) => t("brief.roleCount", { count: r.count, role: t(`smartDiff.${r.role}Label`) }))
    .join(", ");
  const shape = t("brief.shape", { files: pr.files.length, additions, deletions });
  const explanation = latestSummary(reviews) ?? (roles ? `${shape}: ${roles}.` : `${shape}.`);

  return (
    <div style={s.card} data-testid="pr-brief">
      <div style={s.badgeCol}>
        {risk ? (
          <Badge color={RISK_COLORS[risk].color} bg={RISK_COLORS[risk].bg} icon={risk === "low" ? undefined : "AlertOctagon"}>
            {t(`brief.risk.${risk}`)}
          </Badge>
        ) : (
          <Badge color="var(--text-muted)" bg="var(--info-bg)">
            {t("brief.risk.unknown")}
          </Badge>
        )}
      </div>
      <div style={s.body}>
        <div style={s.headline}>{intent?.summary ? firstSentence(intent.summary) : pr.title}</div>
        <div style={s.explanation} title={explanation}>
          {explanation}
        </div>
        <div style={s.foot}>
          <span style={s.status}>
            {reviewed ? t("brief.reviewed", { count: active }) : t("brief.notReviewed")}
          </span>
          <RunReviewDropdown
            prId={prId}
            kind={reviewed ? "secondary" : "primary"}
            warnMerged={pr.status !== "open"}
            onRunStart={onRunStart}
          />
        </div>
      </div>
      <div style={s.refresh}>
        <IconBtn icon="RefreshCw" label={t("brief.refresh")} size={26} onClick={() => detect.mutate()} />
      </div>
    </div>
  );
}
