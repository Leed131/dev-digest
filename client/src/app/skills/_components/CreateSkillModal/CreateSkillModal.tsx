/* CreateSkillModal — "Add Skill → Create skill": empty form, saved as a
   manual skill (enabled). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Modal } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { useCreateSkill } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { SkillForm, type SkillDraft } from "../SkillForm";

const FOOTER: React.CSSProperties = { display: "flex", gap: 10, justifyContent: "flex-end" };

export function CreateSkillModal({ onClose, onCreated }: { onClose: () => void; onCreated?: (s: Skill) => void }) {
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
    <Modal
      width={760}
      title={t("create.title")}
      subtitle={t("create.subtitle")}
      onClose={onClose}
      footer={
        <div style={FOOTER}>
          <Button kind="ghost" onClick={onClose}>
            {t("editor.cancel")}
          </Button>
          <Button kind="primary" icon="Plus" onClick={submit} disabled={!valid || create.isPending}>
            {create.isPending ? t("create.creating") : t("create.create")}
          </Button>
        </div>
      }
    >
      <div style={{ padding: 24 }}>
        <SkillForm value={draft} onChange={setDraft} />
      </div>
    </Modal>
  );
}
