/* OverviewTab — PR brief (risk, headline, explanation, Run Review), the PR
   intent and the PR description, in the design's order. Blast radius is not
   shown yet: it needs the repo map (L04). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SectionLabel } from "@devdigest/ui";
import type { PrDetail, ReviewRecord } from "@devdigest/shared";
import { IntentCard } from "../IntentCard";
import { PrBriefCard } from "./_components/PrBriefCard";
import { s } from "./styles";

interface OverviewTabProps {
  prId: string | null;
  pr: Pick<PrDetail, "title" | "body" | "status" | "files">;
  reviews: ReviewRecord[];
  /** Fired when a review is started from the brief (switches to Agent runs). */
  onRunStart?: () => void;
}

export function OverviewTab({ prId, pr, reviews, onRunStart }: OverviewTabProps) {
  const t = useTranslations("prReview");
  return (
    <div style={s.stack}>
      {prId && (
        <section>
          <SectionLabel icon="FileText">{t("brief.title")}</SectionLabel>
          <PrBriefCard prId={prId} pr={pr} reviews={reviews} onRunStart={onRunStart} />
        </section>
      )}
      {prId && (
        <section>
          <SectionLabel icon="Target">{t("intent.title")}</SectionLabel>
          <IntentCard prId={prId} />
        </section>
      )}
      {pr.body && (
        <section>
          <SectionLabel icon="MessageSquare">{t("overview.description")}</SectionLabel>
          <div style={s.descriptionBox}>{pr.body}</div>
        </section>
      )}
    </div>
  );
}
