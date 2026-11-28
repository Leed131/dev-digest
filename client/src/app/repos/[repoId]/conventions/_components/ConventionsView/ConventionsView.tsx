/* ConventionsView — Skills Lab → Conventions for one repo: run the extractor,
   review each candidate (accept / reject / edit), then merge the accepted ones
   into a skill. Empty state until the first scan; a clear error on failure. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, EmptyState, ErrorState, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { useConventions, useExtractConventions, useUpdateConvention } from "@/lib/hooks/conventions";
import { useActiveRepo, useRepoNotFound } from "@/lib/repo-context";
import { githubBlobUrl } from "@/lib/github-urls";
import { ApiError } from "@/lib/api";
import { timeAgo } from "../../helpers";
import { ConventionCard } from "../ConventionCard";
import { CreateSkillFromConventionsModal } from "../CreateSkillFromConventionsModal";
import { s } from "./styles";

export function ConventionsView({ repoId }: { repoId: string }) {
  const t = useTranslations("conventions");
  const router = useRouter();
  const { repos } = useActiveRepo();
  const repoNotFound = useRepoNotFound(repoId);
  const repo = repos.find((r) => r.id === repoId);
  const repoName = repo?.full_name ?? t("page.repoFallback");
  const { data, isLoading, isError, refetch } = useConventions(repoId);
  const extract = useExtractConventions(repoId);
  const update = useUpdateConvention(repoId);
  const [modalOpen, setModalOpen] = React.useState(false);

  const crumb = [{ label: t("page.crumbLab") }, { label: t("page.crumbConventions") }];
  if (repoNotFound) {
    return (
      <AppShell crumb={crumb}>
        <RepoNotFound />
      </AppShell>
    );
  }

  const conventions = data?.conventions ?? [];
  const accepted = conventions.filter((c) => c.status === "accepted").length;
  const scanned = !!data?.last_scan_at;
  const fileUrl = repo
    ? (path: string, start?: number, end?: number) => githubBlobUrl(repo.full_name, repo.default_branch, path, start, end)
    : undefined;
  const extractError = extract.error
    ? `${t("page.extractionFailed")}: ${extract.error instanceof ApiError ? extract.error.message : String(extract.error)}`
    : null;

  const subtitle = scanned
    ? `${t("page.candidateCount", { count: conventions.length })} · ${t("page.lastScan", { when: timeAgo(data!.last_scan_at!) })}`
    : t("page.subtitle");

  return (
    <AppShell crumb={crumb}>
      {modalOpen && (
        <CreateSkillFromConventionsModal
          conventions={conventions}
          repoFullName={repoName}
          onClose={() => setModalOpen(false)}
          onCreated={(skill) => router.push(`/skills?id=${skill.id}`)}
        />
      )}
      <div style={s.container}>
        <div style={s.header}>
          <div style={s.titleCol}>
            <h1 style={s.h1}>
              {t("page.headingPrefix")}
              <span className="mono">{repoName}</span>
            </h1>
            <p style={s.subtitle}>{subtitle}</p>
          </div>
          {scanned && (
            <div style={s.actions}>
              <span style={s.count}>{t("page.acceptedCount", { accepted, total: conventions.length })}</span>
              <Button icon="RefreshCw" loading={extract.isPending} onClick={() => extract.mutate()}>
                {extract.isPending ? t("page.scanning") : t("page.rescan")}
              </Button>
              <Button
                kind="primary"
                icon="Sparkles"
                disabled={accepted === 0}
                title={accepted === 0 ? t("page.createSkillHint") : undefined}
                onClick={() => setModalOpen(true)}
              >
                {t("page.createSkill")}
              </Button>
            </div>
          )}
        </div>

        {extractError && (
          <div role="alert" style={s.error}>
            {extractError}
          </div>
        )}

        {isError ? (
          <ErrorState title={t("page.loadError")} onRetry={() => refetch()} />
        ) : isLoading ? (
          <div style={s.list}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={160} />
            ))}
          </div>
        ) : !scanned ? (
          <EmptyState
            icon="ListChecks"
            title={t("page.empty.title")}
            body={t("page.empty.body")}
            cta={extract.isPending ? t("page.scanning") : t("page.empty.cta")}
            ctaLoading={extract.isPending}
            onCta={() => extract.mutate()}
          />
        ) : conventions.length === 0 ? (
          <EmptyState icon="ListChecks" title={t("page.noneFound.title")} body={t("page.noneFound.body")} />
        ) : (
          <div style={s.list}>
            {conventions.map((c) => (
              <ConventionCard
                key={c.id}
                convention={c}
                fileUrl={fileUrl}
                busy={update.isPending && update.variables?.id === c.id}
                onStatus={(status) => update.mutate({ id: c.id, patch: { status } })}
                onEditRule={(rule) => update.mutate({ id: c.id, patch: { rule } })}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
