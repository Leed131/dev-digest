/* ProjectContextView — view-only Project Context screen for one repo: the
   documents the server can attach (specs/, docs/, insights/) with a filter,
   a rendered markdown preview, "used by N agents" and a files/tokens footer.
   No editing: documents are changed in the repository, not here. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { EmptyState, ErrorState, Icon, Markdown, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { ContextDocTypeBadge } from "@/components/project-context";
import { useContextDocContent, useContextDocs } from "@/lib/hooks/project-context";
import { useActiveRepo, useRepoNotFound } from "@/lib/repo-context";
import { s } from "./styles";

export function ProjectContextView({ repoId }: { repoId: string }) {
  const t = useTranslations("projectContext");
  const { repos } = useActiveRepo();
  const repoNotFound = useRepoNotFound(repoId);
  const repo = repos.find((r) => r.id === repoId);
  const { data, isLoading, isError, refetch } = useContextDocs(repoId);
  const [filter, setFilter] = React.useState("");
  const [picked, setPicked] = React.useState<string | null>(null);

  const docs = data?.docs ?? [];
  const q = filter.trim().toLowerCase();
  const visible = q ? docs.filter((d) => d.path.toLowerCase().includes(q)) : docs;
  const selected = docs.find((d) => d.path === picked) ?? docs[0] ?? null;
  const content = useContextDocContent(repoId, selected?.path ?? null);
  const totalTokens = docs.reduce((sum, d) => sum + d.tokens, 0);

  const crumb = [{ label: t("page.crumb") }];
  if (repoNotFound) {
    return (
      <AppShell crumb={crumb}>
        <RepoNotFound />
      </AppShell>
    );
  }

  let main: React.ReactNode;
  if (isLoading) {
    main = <Skeleton height={200} />;
  } else if (isError || !data) {
    main = <ErrorState title={t("page.loadError")} onRetry={() => refetch()} />;
  } else if (!data.available) {
    main = <EmptyState icon="FileText" title={t("page.unavailableTitle")} body={data.reason ?? t("unavailable")} />;
  } else if (docs.length === 0) {
    main = <EmptyState icon="FileText" title={t("page.emptyTitle")} body={t("empty")} />;
  } else {
    main = null;
  }

  if (main) {
    return (
      <AppShell crumb={crumb}>
        <div style={s.center}>{main}</div>
      </AppShell>
    );
  }

  return (
    <AppShell crumb={crumb}>
      <div style={s.layout}>
        <aside style={s.left}>
          <div style={s.leftHead}>
            <span style={s.listTitle}>{t("page.listTitle")}</span>
            {repo && <span className="mono" style={s.branch}>{t("page.branch", { branch: repo.default_branch })}</span>}
          </div>
          <div style={s.filter}>
            <input
              type="search"
              aria-label={t("filterPlaceholder")}
              placeholder={t("filterPlaceholder")}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={s.filterInput}
            />
          </div>
          <div style={s.list}>
            {visible.length === 0 && <p style={s.footer}>{t("noMatches", { q: filter })}</p>}
            {visible.map((d) => (
              <button
                key={d.path}
                type="button"
                data-testid="context-doc-item"
                aria-current={selected?.path === d.path}
                title={d.path}
                style={s.item(selected?.path === d.path)}
                onClick={() => setPicked(d.path)}
              >
                <Icon.FileText size={14} />
                <span className="mono" style={s.itemName}>{d.name}</span>
                <ContextDocTypeBadge type={d.type} />
              </button>
            ))}
          </div>
          <div style={s.footer} data-testid="context-footer">
            {t("page.footer", { files: docs.length, tokens: totalTokens.toLocaleString("en-US") })}
          </div>
        </aside>
        <section style={s.right}>
          {selected && (
            <>
              <div style={s.rightHead}>
                <span className="mono" style={s.docName}>{selected.name}</span>
                <span style={s.previewTab}>{t("page.preview")}</span>
                <span style={s.spacer} />
                <span style={s.usedBy} data-testid="context-used-by">
                  {t("page.usedBy", { count: selected.used_by })}
                </span>
              </div>
              <div style={s.body}>
                {content.isLoading ? (
                  <Skeleton height={200} />
                ) : content.isError || !content.data ? (
                  <ErrorState title={t("preview.errorTitle")} body={t("preview.errorBody")} />
                ) : (
                  <div data-testid="context-doc-preview">
                    <Markdown>{content.data.content}</Markdown>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
