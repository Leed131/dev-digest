/* SkillCard — one skill in the list: name, enabled toggle, description, type,
   source, "N agents". Imported skills (untrusted origin) that are still
   disabled get a "needs vetting" mark; extracted skills come from the user's
   own repo, so they do not. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, Toggle } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { SkillTypeBadge, SKILL_TYPE_COLORS } from "@/components/skill-type-badge";
import { s } from "./styles";

/** Sources with an untrusted origin (uploaded or fetched), vetted before use. */
const IMPORTED_SOURCES = new Set<Skill["source"]>(["imported", "imported_url", "community"]);

export function SkillCard({
  skill,
  active,
  onClick,
  onToggle,
}: {
  skill: Skill;
  active?: boolean;
  onClick?: () => void;
  onToggle?: (enabled: boolean) => void;
}) {
  const t = useTranslations("skills");
  const imported = IMPORTED_SOURCES.has(skill.source);
  const SourceIcon = imported ? Icon.Upload : skill.source === "extracted" ? Icon.Sparkles : Icon.Edit;
  const color = SKILL_TYPE_COLORS[skill.type].color;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={!!active}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        onClick?.();
      }}
      style={s.card(!!active, skill.enabled)}
      data-testid={`skill-card-${skill.name}`}
    >
      <div style={s.headerRow}>
        <div style={s.iconBox(color)}>
          <Icon.Sparkles size={14} />
        </div>
        <span className="mono" style={s.name}>
          {skill.name}
        </span>
        {onToggle && (
          // The wrapping <label> gives the switch its accessible name.
          <label onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <span style={s.srOnly}>{t("card.enableLabel", { name: skill.name })}</span>
            <Toggle on={skill.enabled} onChange={onToggle} size={14} />
          </label>
        )}
      </div>
      <div style={s.description}>{skill.description || "—"}</div>
      <div style={s.metaRow}>
        <SkillTypeBadge type={skill.type} />
        <span style={s.source}>
          <SourceIcon size={11} />
          {t(`source.${skill.source}`)}
        </span>
        {imported && !skill.enabled && (
          <span style={s.vetting} title={t("card.vettingTitle")}>
            <Icon.AlertTriangle size={11} />
            {t("card.needsVetting")}
          </span>
        )}
      </div>
      <div style={s.footer}>{t("card.agents", { count: skill.agents_count ?? 0 })}</div>
    </div>
  );
}
