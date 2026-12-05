/* SkillContextSection — Skill editor → Context: "Project context to use".
   Same list as the agent tab; any agent using this skill inherits the
   attached documents. Saved at once, reverted if the save fails. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Skeleton } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { ContextRepoPicker, ProjectContextList } from "@/components/project-context";
import { useSetSkillContextDocs, useSkillContextDocs } from "@/lib/hooks/project-context";
import { useActiveRepo } from "@/lib/repo-context";
import { serializePaths } from "./helpers";
import { s } from "./styles";

export function SkillContextSection({ skill }: { skill: Skill }) {
  const t = useTranslations("skills");
  const { repos, activeRepo } = useActiveRepo();
  const { data, isLoading } = useSkillContextDocs(skill.id);
  const save = useSetSkillContextDocs(skill.id);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [paths, setPaths] = React.useState<string[]>([]);

  const saved = data?.paths;
  React.useEffect(() => {
    if (saved) setPaths(saved);
  }, [saved]);

  const repoId = picked ?? activeRepo?.id ?? repos[0]?.id ?? null;

  const commit = (next: string[]) => {
    setPaths(next);
    save.mutate(next, {
      onError: () => {
        if (saved) setPaths(saved);
      },
    });
  };

  if (isLoading) return <Skeleton height={200} />;

  return (
    <div style={s.wrap}>
      {repos.length > 0 && <ContextRepoPicker repos={repos} value={repoId} onChange={setPicked} />}
      <ProjectContextList
        repoId={repoId}
        paths={paths}
        onChange={commit}
        saving={save.isPending}
        variant="skill"
      />
      {paths.length > 0 && (
        <>
          <div style={s.label}>{t("editor.context.serializesAs")}</div>
          <pre className="mono" style={s.box} data-testid="skill-context-serialized">
            {serializePaths(t("editor.context.serializeHeading"), paths)}
          </pre>
        </>
      )}
    </div>
  );
}
