/* ContextTab — Agent editor → Context. Attach repository documents (specs/,
   docs/, insights/) by hand; only their paths are stored. Documents inherited
   from enabled skills are listed read-only. Each change is saved at once (the
   whole ordered set) and reverted if the save fails. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { EmptyState, SelectInput, Skeleton } from "@devdigest/ui";
import type { Agent } from "@devdigest/shared";
import { ProjectContextList } from "@/components/project-context";
import { useAgentContextDocs, useSetAgentContextDocs } from "@/lib/hooks/project-context";
import { useActiveRepo } from "@/lib/repo-context";
import { s } from "./styles";

export function ContextTab({ agent }: { agent: Agent }) {
  const t = useTranslations("agents");
  const { repos, activeRepo } = useActiveRepo();
  const { data, isLoading } = useAgentContextDocs(agent.id);
  const save = useSetAgentContextDocs(agent.id);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [paths, setPaths] = React.useState<string[]>([]);

  const saved = data?.paths;
  React.useEffect(() => {
    if (saved) setPaths(saved);
  }, [saved]);

  const repoId = picked ?? activeRepo?.id ?? repos[0]?.id ?? null;

  const commit = (next: string[]) => {
    setPaths(next);
    // On failure (the global handler shows the toast) go back to the saved state.
    save.mutate(next, {
      onError: () => {
        if (saved) setPaths(saved);
      },
    });
  };

  if (isLoading) return <Skeleton height={200} />;
  if (repos.length === 0) return <EmptyState icon="FileText" title={t("context.noRepos")} />;

  return (
    <div style={s.wrap}>
      <div style={s.picker}>
        <span style={s.pickerLabel}>{t("context.repository")}</span>
        <div style={s.pickerSelect}>
          <SelectInput
            value={repoId ?? ""}
            onChange={setPicked}
            options={repos.map((r) => ({ value: r.id, label: r.full_name }))}
            mono={false}
          />
        </div>
      </div>
      <ProjectContextList
        repoId={repoId}
        paths={paths}
        onChange={commit}
        saving={save.isPending}
        variant="agent"
        inherited={data?.inherited ?? []}
      />
    </div>
  );
}
