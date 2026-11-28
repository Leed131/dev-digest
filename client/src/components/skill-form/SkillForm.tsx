/* SkillForm — the skill's editable fields (name, description, type, markdown
   body). Controlled; shared by the Skills page (editor, Create, Import) and
   the Conventions page ("Create skill from conventions"). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { FormField, SelectInput, Textarea, TextInput } from "@devdigest/ui";
import type { SkillType } from "@devdigest/shared";
import { SKILL_TYPES } from "@/components/skill-type-badge";
import { approxTokens } from "@/lib/approx-tokens";
import { s } from "./styles";

export interface SkillDraft {
  name: string;
  description: string;
  type: SkillType;
  body: string;
}

export function SkillForm({
  value,
  onChange,
  dirty,
  extra,
}: {
  value: SkillDraft;
  onChange: (next: SkillDraft) => void;
  dirty?: boolean;
  /** Extra controls rendered between Type and the body (e.g. an Enabled toggle). */
  extra?: React.ReactNode;
}) {
  const t = useTranslations("skills");
  const set = <K extends keyof SkillDraft>(k: K) => (v: SkillDraft[K]) => onChange({ ...value, [k]: v });
  const typeOptions = SKILL_TYPES.map((ty) => ({ value: ty, label: t(`type.${ty}`) }));
  return (
    <>
      <FormField label={t("editor.name")} required>
        <TextInput value={value.name} onChange={set("name")} placeholder={t("editor.namePlaceholder")} />
      </FormField>
      <FormField label={t("editor.description")} hint={t("editor.descriptionHint")}>
        <TextInput
          value={value.description}
          onChange={set("description")}
          placeholder={t("editor.descriptionPlaceholder")}
        />
      </FormField>
      <FormField label={t("editor.type")}>
        <SelectInput value={value.type} onChange={(v) => set("type")(v as SkillType)} options={typeOptions} />
      </FormField>
      {extra}
      <FormField
        label={t("editor.body")}
        required
        hint={t("editor.bodyHint")}
        right={
          <span style={s.bodyMeta}>
            {dirty && <span style={s.unsaved}>{t("editor.unsaved")}</span>}
            <span className="mono">{t("editor.tokens", { count: approxTokens(value.body) })}</span>
          </span>
        }
      >
        <Textarea value={value.body} onChange={set("body")} rows={18} mono />
      </FormField>
    </>
  );
}
