/* OverviewTab — the design's compact layout: the PR brief full width, then a
   two-column grid of equal-height boxes, Intent (left) and Blast radius
   (right). The raw PR description is not repeated here (the brief and intent
   summarise it; GitHub has the full text). Blast radius is read from the
   repo-intel index by BlastRadiusCard (no LLM call). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SectionLabel } from "@devdigest/ui";
import type { PrDetail, ReviewRecord } from "@devdigest/shared";
import { IntentCard } from "../IntentCard";
import { PrBriefCard } from "./_components/PrBriefCard";
import { BlastRadiusCard } from "./_components/BlastRadiusCard";
import { s } from "./styles";

interface OverviewTabProps {
  prId: string | null;
  repoId: string;
  /** For GitHub caller links; plain text when unknown. */
  repoFullName: string | null;
  headSha: string | null;
  pr: Pick<PrDetail, "title" | "status" | "files">;
  reviews: ReviewRecord[];
  /** Fired when a review is started from the brief (switches to Agent runs). */
  onRunStart?: () => void;
  /** Opens a file (and line) in Files changed; wired by PrDetailView. */
  onOpenFile?: (path: string, line?: number) => void;
}

export function OverviewTab({ prId, repoId, repoFullName, headSha, pr, reviews, onRunStart }: OverviewTabProps) {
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
            <div style={s.box}>
              <BlastRadiusCard prId={prId} repoId={repoId} repoFullName={repoFullName} headSha={headSha} />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
