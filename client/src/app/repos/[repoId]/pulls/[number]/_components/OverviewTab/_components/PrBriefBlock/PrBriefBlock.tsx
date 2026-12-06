/* PrBriefBlock — the Overview "PR brief": the verdict banner of the latest
   review (hidden without a review), the model-written brief summary with its
   own cost chip, Intent + Risk areas (left) next to Blast radius (right), and
   the full-width Review focus list. The brief is generated only on click
   (Generate / refresh icon / Regenerate): mounting never calls the model, a
   failed generation keeps the previous brief, a moved PR head only shows a
   notice. Intent and Blast radius are the live cards, passed in as slots. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, IconBtn, SectionLabel, Skeleton } from "@devdigest/ui";
import type { PrBriefRecord, PrDetail, ReviewRecord, Verdict } from "@devdigest/shared";
import { usePrBrief, useGenerateBrief } from "@/lib/hooks/brief";
import { RunCostBadge } from "@/components/run-cost-badge";
import { VerdictBanner } from "../../../VerdictBanner";
import { BriefRiskAreas } from "./_components/BriefRiskAreas";
import { BriefReviewFocus } from "./_components/BriefReviewFocus";
import { briefErrorReason } from "./helpers";
import { s } from "./styles";

const NO_PATHS: ReadonlySet<string> = new Set();

export function PrBriefBlock({
  prId,
  pr,
  reviews,
  repoFullName,
  headSha,
  onOpenFile,
  intent,
  blast,
}: {
  prId: string;
  pr: Pick<PrDetail, "files">;
  reviews: ReviewRecord[];
  repoFullName: string | null;
  headSha: string | null;
  onOpenFile?: (path: string, line?: number) => void;
  /** The live Intent card and Blast radius card. */
  intent: React.ReactNode;
  blast: React.ReactNode;
}) {
  const t = useTranslations("brief");
  const tp = useTranslations("prReview");
  const { data: brief, isLoading } = usePrBrief(prId);
  const generate = useGenerateBrief(prId);
  const generating = generate.isPending;
  const prPaths = React.useMemo(
    () => (pr.files.length ? new Set(pr.files.map((f) => f.path)) : NO_PATHS),
    [pr.files],
  );

  const latest = reviews[0];
  const banner = latest && latest.verdict ? latest : null;
  const regenerate = () => generate.mutate();

  const refresh = brief ? (
    <IconBtn icon="RefreshCw" label={t("refresh")} size={26} onClick={regenerate} />
  ) : null;
  const notes = brief ? <BriefNotes brief={brief} onRegenerate={regenerate} /> : null;
  let top: React.ReactNode;
  if (isLoading || generating) {
    top = (
      <div style={s.card} data-testid="brief-skeleton" role="status" aria-live="polite" aria-busy="true" aria-label={t("generating")}>
        <div style={s.skeleton}>
          <Skeleton height={14} />
          <Skeleton height={14} width="80%" />
        </div>
      </div>
    );
  } else if (banner) {
    top = (
      <div data-testid={brief ? "brief-summary" : undefined}>
        <VerdictBanner
          verdict={banner.verdict as Verdict}
          summary={brief ? brief.summary : banner.summary}
          score={banner.score}
          findingsCount={banner.findings.length}
          blockers={banner.findings.filter((f) => f.severity === "CRITICAL" && !f.dismissed_at).length}
          costUsd={banner.cost_usd}
          tokensIn={banner.tokens_in}
          tokensOut={banner.tokens_out}
          // Once a brief exists, the cost line is the brief's own cost (design, AC-39).
          costSlot={
            brief ? (
              <span data-testid="brief-cost">
                <BriefCost brief={brief} />
              </span>
            ) : undefined
          }
          action={refresh}
        >
          {notes}
          {!brief && <GenerateCta onGenerate={regenerate} inline />}
        </VerdictBanner>
      </div>
    );
  } else if (brief) {
    top = (
      <div style={s.card} data-testid="brief-summary">
        <div style={s.summaryRow}>
          <p style={s.summary}>{brief.summary}</p>
          {refresh}
        </div>
        {notes}
        <div style={s.foot} data-testid="brief-cost">
          <BriefCost brief={brief} />
        </div>
      </div>
    );
  } else {
    top = <GenerateCta onGenerate={regenerate} />;
  }

  return (
    <div style={s.stack}>
      <section style={s.top}>
        <SectionLabel icon="FileText">{t("title")}</SectionLabel>
        {generate.isError && (
          <div role="alert" style={s.error} data-testid="brief-error">
            <span>{t(`error.${briefErrorReason(generate.error)}`)}</span>
            <Button kind="ghost" size="sm" icon="RefreshCw" onClick={regenerate}>
              {t("retry")}
            </Button>
          </div>
        )}
        {top}
      </section>

      <div style={s.grid}>
        <section style={s.panel} aria-label={tp("intent.title")}>
          <SectionLabel icon="Target">{tp("intent.title")}</SectionLabel>
          {intent}
          {brief && !generating && (
            <BriefRiskAreas
              risks={brief.risks}
              prPaths={prPaths}
              repoFullName={repoFullName}
              headSha={headSha}
              onOpenFile={onOpenFile}
            />
          )}
        </section>
        <section style={s.panel} aria-label={tp("blast.title")}>
          <SectionLabel icon="GitBranch">{tp("blast.title")}</SectionLabel>
          {blast}
        </section>
      </div>

      {brief && !generating && (
        <BriefReviewFocus
          items={brief.review_focus}
          prPaths={prPaths}
          repoFullName={repoFullName}
          headSha={headSha}
          onOpenFile={onOpenFile}
        />
      )}
    </div>
  );
}

function GenerateCta({ onGenerate, inline = false }: { onGenerate: () => void; inline?: boolean }) {
  const t = useTranslations("brief");
  const body = (
    <>
      {!inline && <span style={s.title}>{t("generate")}</span>}
      <span style={s.muted}>{t("generateHint")}</span>
      <div>
        <Button kind="secondary" size="sm" icon="Sparkles" onClick={onGenerate}>
          {t("generate")}
        </Button>
      </div>
    </>
  );
  return inline ? (
    <div style={s.inlineCta} data-testid="brief-empty">
      {body}
    </div>
  ) : (
    <div style={s.card} data-testid="brief-empty">
      {body}
    </div>
  );
}

function BriefCost({ brief }: { brief: PrBriefRecord }) {
  const t = useTranslations("brief");
  return brief.cost_usd != null ? (
    <RunCostBadge
      variant="usage"
      costUsd={brief.cost_usd}
      tokensIn={brief.tokens_in}
      tokensOut={brief.tokens_out}
      title={t("cost.title")}
      ariaLabel={(cost) => t("cost.aria", { cost })}
    />
  ) : (
    <span className="mono" style={s.muted} title={t("cost.title")}>
      {t("cost.unknown")}
    </span>
  );
}

function BriefNotes({ brief, onRegenerate }: { brief: PrBriefRecord; onRegenerate: () => void }) {
  const t = useTranslations("brief");
  return (
    <>
      {brief.stale && (
        <div role="status" style={s.notice} data-testid="brief-stale">
          <span>{t("stale")}</span>
          <Button kind="secondary" size="sm" icon="RefreshCw" onClick={onRegenerate}>
            {t("regenerate")}
          </Button>
        </div>
      )}
      {brief.missing.length > 0 && (
        <span style={s.muted} data-testid="brief-missing">
          {t("missing.prefix")}:{" "}
          {brief.missing.map((m) => `${t(`missing.item.${m.item}`)} — ${missingReason(t, m.reason)}`).join(", ")}
        </span>
      )}
    </>
  );
}

const KNOWN_MISSING_REASONS = new Set([
  "not_detected",
  "none_attached",
  "unavailable",
  "flag_off",
  "index_failed",
  "index_partial",
  "repo_too_large",
  "no_data",
]);

function missingReason(t: ReturnType<typeof useTranslations>, reason: string): string {
  return KNOWN_MISSING_REASONS.has(reason) ? t(`missing.reason.${reason}`) : t("missing.reason.unknown");
}
