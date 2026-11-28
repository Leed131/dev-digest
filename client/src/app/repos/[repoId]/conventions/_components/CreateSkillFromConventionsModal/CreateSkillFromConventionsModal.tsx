/* CreateSkillFromConventionsModal — merges the ACCEPTED conventions into one
   skill draft (name, description, type convention, markdown body), lets the
   user edit everything, then saves it as `source: extracted`. Enabled is off
   by default so the merged body is reviewed before it reaches a prompt. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Modal, Toggle } from "@devdigest/ui";
import type { ConventionCandidate, Skill } from "@devdigest/shared";
import { SkillForm, type SkillDraft } from "@/components/skill-form";
import { useCreateSkill } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { ApiError } from "@/lib/api";
import { buildConventionsSkill } from "../../helpers";
import { s } from "./styles";

export function CreateSkillFromConventionsModal({
  conventions,
  repoFullName,
  onClose,
  onCreated,
}: {
  conventions: ConventionCandidate[];
  repoFullName: string;
  onClose: () => void;
  onCreated?: (skill: Skill) => void;
}) {
  const t = useTranslations("conventions");
  const toast = useToast();
  const create = useCreateSkill();
  const merged = React.useMemo(() => buildConventionsSkill(conventions, repoFullName), [conventions, repoFullName]);
  const acceptedCount = conventions.filter((c) => c.status === "accepted").length;
  const [draft, setDraft] = React.useState<SkillDraft>({
    name: merged.name,
    description: merged.description,
    type: "convention",
    body: merged.body,
  });
  const [enabled, setEnabled] = React.useState(false);
  const valid = draft.name.trim().length > 0 && draft.body.trim().length > 0;

  const submit = () =>
    create.mutate(
      { ...draft, source: "extracted", enabled, evidence_files: merged.evidence_files },
      {
        onSuccess: (skill) => {
          toast.success(t("modal.createdToast", { name: skill.name }));
          onCreated?.(skill);
          onClose();
        },
        onError: (err) => toast.error(err instanceof ApiError ? err.message : t("modal.failed")),
      },
    );

  return (
    <Modal
      width={760}
      title={t("modal.title")}
      subtitle={t("modal.subtitle", { count: acceptedCount, repo: repoFullName })}
      onClose={onClose}
      footer={
        <div style={s.footer}>
          <span style={s.footerNote}>{t("modal.footer")}</span>
          <Button kind="ghost" onClick={onClose}>
            {t("modal.cancel")}
          </Button>
          <Button kind="primary" icon="Sparkles" onClick={submit} disabled={!valid || create.isPending}>
            {create.isPending ? t("modal.creating") : t("modal.create")}
          </Button>
        </div>
      }
    >
      <div style={s.body}>
        <SkillForm
          value={draft}
          onChange={setDraft}
          dirty
          extra={
            <div style={s.enabledRow}>
              <label style={s.enabledLabel}>
                {t("modal.enabled")}{" "}
                <Toggle on={enabled} onChange={setEnabled} size={14} />
              </label>
              <span style={s.hint}>{t("modal.enabledHint")}</span>
            </div>
          }
        />
      </div>
    </Modal>
  );
}
