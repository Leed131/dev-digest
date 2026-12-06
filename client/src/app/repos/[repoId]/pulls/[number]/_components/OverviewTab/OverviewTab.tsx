/* OverviewTab — the design's compact layout, composed by PrBriefBlock: the
   verdict banner + brief summary full width, a two-column grid of Intent
   (+ Risk areas) and Blast radius, then Review focus. The raw PR description
   is not repeated here. Blast radius is read from the repo-intel index by
   BlastRadiusCard (no LLM call); the brief is generated only on click. */
"use client";

import React from "react";
import type { PrDetail, ReviewRecord } from "@devdigest/shared";
import { IntentCard } from "../IntentCard";
import { PrBriefBlock } from "./_components/PrBriefBlock";
import { BlastRadiusCard } from "./_components/BlastRadiusCard";

interface OverviewTabProps {
  prId: string | null;
  repoId: string;
  /** For GitHub caller links; plain text when unknown. */
  repoFullName: string | null;
  headSha: string | null;
  pr: Pick<PrDetail, "title" | "status" | "files">;
  reviews: ReviewRecord[];
  /** Opens a file (and line) in Files changed; wired by PrDetailView. */
  onOpenFile?: (path: string, line?: number) => void;
}

export function OverviewTab({ prId, repoId, repoFullName, headSha, pr, reviews, onOpenFile }: OverviewTabProps) {
  if (!prId) return null;
  return (
    <PrBriefBlock
      prId={prId}
      pr={pr}
      reviews={reviews}
      repoFullName={repoFullName}
      headSha={headSha}
      onOpenFile={onOpenFile}
      intent={<IntentCard prId={prId} compact />}
      blast={<BlastRadiusCard prId={prId} repoId={repoId} repoFullName={repoFullName} headSha={headSha} bare />}
    />
  );
}
