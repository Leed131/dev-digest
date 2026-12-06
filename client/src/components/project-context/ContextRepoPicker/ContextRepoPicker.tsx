/* ContextRepoPicker — which repository's documents to list. Defaults to the
   active repo; the choice is local to the editor (it does not switch the shell). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SelectInput } from "@devdigest/ui";
import type { Repo } from "@devdigest/shared";
import { s } from "./styles";

export function ContextRepoPicker({
  repos,
  value,
  onChange,
}: {
  repos: Pick<Repo, "id" | "full_name">[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  const t = useTranslations("projectContext");
  return (
    <div style={s.picker}>
      <span style={s.label}>{t("repository")}</span>
      <div style={s.select}>
        <SelectInput
          value={value ?? ""}
          onChange={onChange}
          options={repos.map((r) => ({ value: r.id, label: r.full_name }))}
          mono={false}
        />
      </div>
    </div>
  );
}
