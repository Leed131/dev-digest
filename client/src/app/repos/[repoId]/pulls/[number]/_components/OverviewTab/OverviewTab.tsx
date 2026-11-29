/* OverviewTab — the design's compact layout: the PR brief full width, then a
   two-column grid of equal-height boxes, Intent (left) and Blast radius
   (right), then the PR description. Blast radius is a placeholder until the
   repo map (L04) exposes it. */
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
        <div style={s.grid}>
          <section style={s.cell}>
            <SectionLabel icon="Target">{t("intent.title")}</SectionLabel>
            <div style={s.box}>
              <IntentCard prId={prId} />
            </div>
          </section>
          <section style={s.cell}>
            <SectionLabel icon="GitBranch">{t("blast.title")}</SectionLabel>
            <div style={s.box} data-testid="blast-placeholder">
              <div style={s.placeholder}>
                <span style={s.placeholderTitle}>{t("blast.emptyTitle")}</span>
                <span style={s.placeholderBody}>{t("blast.emptyBody")}</span>
              </div>
            </div>
          </section>
        </div>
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
