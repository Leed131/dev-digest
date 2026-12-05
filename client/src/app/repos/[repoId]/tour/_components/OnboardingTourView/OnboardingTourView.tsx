/* OnboardingTourView — per-repo onboarding tour screen. Owns the data flow and
   the non-tour states: loading, load error, not found, empty (no tour yet),
   no index (index first) and generating. The tour itself is rendered below. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { EmptyState, ErrorState, Icon } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { useGenerateOnboarding, useOnboarding } from "@/lib/hooks/onboarding";
import { useResyncRepoIntel } from "@/lib/hooks/repo-intel";
import { useActiveRepo, useRepoNotFound } from "@/lib/repo-context";
import { isNotFoundError, repoShortName } from "./helpers";
import { s } from "./styles";

export function OnboardingTourView({ repoId, shared = false }: { repoId: string; shared?: boolean }) {
  const t = useTranslations("onboarding.tour");
  const { repos } = useActiveRepo();
  const repoNotFound = useRepoNotFound(repoId);
  const { data, isLoading, isError, error, refetch } = useOnboarding(repoId);
  const generate = useGenerateOnboarding(repoId);
  const resync = useResyncRepoIntel(repoId);

  const crumb = [{ label: t("crumb") }];
  const repo = repos.find((r) => r.id === repoId);
  const onGenerate = () => generate.mutate();

  let main: React.ReactNode;
  if (repoNotFound) {
    main = <RepoNotFound />;
  } else if (isLoading) {
    main = (
      <div role="status" style={s.status}>
        <Icon.RefreshCw size={16} style={s.spin} />
        <span>{t("loading")}</span>
      </div>
    );
  } else if (isError && isNotFoundError(error)) {
    main = <EmptyState icon="FileText" title={t("notFound.title")} body={t("notFound.body")} />;
  } else if (isError || !data) {
    main = <ErrorState title={t("loadError")} onRetry={() => refetch()} />;
  } else if (generate.isPending && !data.tour) {
    main = (
      <div role="status" style={s.status}>
        <Icon.RefreshCw size={16} style={s.spin} />
        <span>{t("generating")}</span>
      </div>
    );
  } else if (!data.tour && (data.index.status === "none" || data.index.status === "failed")) {
    main = shared ? (
      <EmptyState icon="FileText" title={t("empty.title")} body={t("empty.sharedBody")} />
    ) : (
      <EmptyState
        icon="Layers"
        title={t("noIndex.title")}
        body={t("noIndex.body")}
        cta={resync.isPending ? t("noIndex.indexing") : t("noIndex.cta")}
        ctaLoading={resync.isPending}
        onCta={() => resync.mutate(undefined, { onSuccess: () => refetch() })}
      />
    );
  } else if (!data.tour) {
    main = shared ? (
      <EmptyState icon="FileText" title={t("empty.title")} body={t("empty.sharedBody")} />
    ) : (
      <>
        <EmptyState
          icon="Workflow"
          title={t("empty.title")}
          body={t("empty.body")}
          cta={t("empty.cta")}
          onCta={onGenerate}
        />
        {generate.isError && (
          <div role="alert" style={s.error}>
            {t("generateError", { message: generate.error.message })}
          </div>
        )}
      </>
    );
  } else {
    main = (
      <h1>{t.rich("heading", {
          name: repoShortName(data.tour.repo_full_name || repo?.full_name || ""),
          repo: (c) => <span>{c}</span>,
        })}</h1>
    );
  }

  return (
    <AppShell crumb={crumb}>
      <div style={s.center}>{main}</div>
    </AppShell>
  );
}
