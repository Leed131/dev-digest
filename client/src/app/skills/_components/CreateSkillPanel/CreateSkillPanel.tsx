/* CreateSkillPanel — "Add skill → Create" tab: empty form, saved as a manual
   skill (enabled). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { useCreateSkill } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { SkillForm, type SkillDraft } from "@/components/skill-form";
import { s as st } from "./styles";

export function CreateSkillPanel({ onClose, onCreated }: { onClose: () => void; onCreated?: (s: Skill) => void }) {
  const t = useTranslations("skills");
  const toast = useToast();
  const create = useCreateSkill();
  const [draft, setDraft] = React.useState<SkillDraft>({
    name: "",
    description: "",
    type: "custom",
    body: t("create.defaultBody"),
  });
  const valid = draft.name.trim().length > 0 && draft.body.trim().length > 0;
  const submit = () =>
    create.mutate(
      { ...draft, source: "manual" },
      {
        onSuccess: (s) => {
          toast.success(t("create.createdToast", { name: s.name }));
          onCreated?.(s);
          onClose();
        },
      },
    );
  return (
    <div>
      <SkillForm value={draft} onChange={setDraft} />
      <div style={st.footer}>
        <Button kind="ghost" onClick={onClose}>
          {t("editor.cancel")}
        </Button>
        <Button kind="primary" icon="Plus" onClick={submit} disabled={!valid || create.isPending}>
          {create.isPending ? t("create.creating") : t("create.create")}
        </Button>
      </div>
    </div>
  );
}
