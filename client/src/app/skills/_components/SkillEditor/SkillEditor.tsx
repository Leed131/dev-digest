/* SkillEditor — right panel of the Skills page: header (name, type, version),
   tabs Config (edit form + enabled + delete), Context (project documents
   attached to the skill), Preview (rendered markdown,
   exactly the text the agent receives) and Versions (history, diff, restore). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Icon, Markdown, Tabs, Toggle } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { SkillTypeBadge } from "@/components/skill-type-badge";
import { useDeleteSkill, useUpdateSkill } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { SkillForm, type SkillDraft } from "@/components/skill-form";
import { SkillVersions } from "../SkillVersions";
import { SkillContextSection } from "./_components/SkillContextSection";
import { diffDraft, draftOf } from "./helpers";
import { s } from "./styles";

export function SkillEditor({ skill, onDeleted }: { skill: Skill; onDeleted?: () => void }) {
  const t = useTranslations("skills");
  const toast = useToast();
  const update = useUpdateSkill();
  const del = useDeleteSkill();
  const [tab, setTab] = React.useState("config");
  const [draft, setDraft] = React.useState<SkillDraft>(() => draftOf(skill));

  // Reset the form when another skill is selected or the saved one changes.
  React.useEffect(() => setDraft(draftOf(skill)), [skill.id, skill.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = diffDraft(skill, draft);
  const dirty = Object.keys(patch).length > 0;
  const bodyDirty = patch.body !== undefined;
  const untrusted = skill.source !== "manual";

  const save = () =>
    update.mutate(
      { id: skill.id, patch },
      { onSuccess: (d) => toast.success(t("editor.savedToast", { version: d.version })) },
    );
  const remove = () => {
    if (!window.confirm(t("editor.deleteConfirm", { name: skill.name }))) return;
    del.mutate(skill.id, {
      onSuccess: () => {
        toast.success(t("editor.deleted"));
        onDeleted?.();
      },
    });
  };

  const tabs = [
    { key: "config", label: t("editor.tabs.config"), icon: "Settings" as const },
    { key: "context", label: t("editor.tabs.context"), icon: "FileText" as const },
    { key: "preview", label: t("editor.tabs.preview"), icon: "Eye" as const },
    { key: "versions", label: t("editor.tabs.versions"), icon: "Clock" as const },
  ];

  return (
    <div style={s.wrap}>
      <div style={s.header}>
        <Icon.Sparkles size={18} style={{ color: "var(--accent)" }} />
        <h1 className="mono" style={s.h1}>
          {skill.name}
        </h1>
        <SkillTypeBadge type={skill.type} />
        <Badge color="var(--text-secondary)" icon="GitCommit">
          {`v${skill.version}`}
        </Badge>
      </div>
      <div style={s.tabs}>
        <Tabs tabs={tabs} value={tab} onChange={setTab} pad="0 28px" />
      </div>
      <div style={s.body}>
        {untrusted && <div style={s.notice}>{t("editor.untrustedNotice")}</div>}
        {tab === "config" ? (
          <div style={s.form}>
            <div style={s.formHeader}>
              <h2 style={s.h2}>{t("editor.configuration")}</h2>
              <div style={s.headerActions}>
                <label style={s.enabled}>
                  {t("editor.enabled")}
                  <Toggle
                    on={skill.enabled}
                    onChange={(enabled) => update.mutate({ id: skill.id, patch: { enabled } })}
                    size={16}
                  />
                </label>
                {dirty && (
                  <Button kind="secondary" size="sm" onClick={() => setDraft(draftOf(skill))}>
                    {t("editor.cancel")}
                  </Button>
                )}
                <Button
                  kind="primary"
                  size="sm"
                  icon="Check"
                  onClick={save}
                  disabled={!dirty || update.isPending || !draft.name.trim() || !draft.body.trim()}
                >
                  {update.isPending ? t("editor.saving") : t("editor.save")}
                </Button>
              </div>
            </div>
            <SkillForm value={draft} onChange={setDraft} dirty={dirty} />
            <div style={s.note}>
              {bodyDirty ? t("editor.versionNote", { next: skill.version + 1 }) : t("editor.versionHint")}
            </div>
            <div style={s.danger}>
              <div>
                <div style={s.dangerTitle}>{t("editor.delete")}</div>
                <div style={s.note}>{t("editor.deleteHint")}</div>
              </div>
              <Button kind="danger" size="sm" icon="Trash" onClick={remove} disabled={del.isPending}>
                {t("editor.delete")}
              </Button>
            </div>
          </div>
        ) : tab === "context" ? (
          <SkillContextSection key={skill.id} skill={skill} />
        ) : tab === "versions" ? (
          <SkillVersions skill={skill} />
        ) : (
          <div style={s.preview}>
            <div style={s.note}>{t("editor.previewHint")}</div>
            <div style={s.previewBody}>
              <Markdown>{draft.body}</Markdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
