/* SkillCard — one skill in the list, laid out like the design:
     name · type · enabled toggle · delete
     description
     source · version
     [agent icon] N agents · X% pull freq · Y% accept
   Imported skills (untrusted origin) that are still disabled get a
   "needs vetting" mark; extracted skills come from the user's own repo, so
   they do not. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, IconBtn, Toggle } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { SkillTypeBadge } from "@/components/skill-type-badge";
import { percent } from "./helpers";
import { s } from "./styles";

/** Sources with an untrusted origin (uploaded or fetched), vetted before use. */
const IMPORTED_SOURCES = new Set<Skill["source"]>(["imported", "imported_url", "community"]);

/** Stops a click/key inside a control from selecting the card. */
const stop = (e: React.SyntheticEvent) => e.stopPropagation();

export function SkillCard({
  skill,
  active,
  onClick,
  onToggle,
  onDelete,
}: {
  skill: Skill;
  active?: boolean;
  onClick?: () => void;
  onToggle?: (enabled: boolean) => void;
  /** Asks to delete the skill; the caller confirms and deletes. */
  onDelete?: () => void;
}) {
  const t = useTranslations("skills");
  const imported = IMPORTED_SOURCES.has(skill.source);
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
        <span className="mono" style={s.name} title={skill.name}>
          {skill.name}
        </span>
        <SkillTypeBadge type={skill.type} />
        {onToggle && (
          // The wrapping <label> gives the switch its accessible name.
          <label style={s.control} onClick={stop} onKeyDown={stop}>
            <span style={s.srOnly}>{t("card.enableLabel", { name: skill.name })}</span>
            <Toggle on={skill.enabled} onChange={onToggle} size={14} />
          </label>
        )}
        {onDelete && (
          <span style={s.control} onClick={stop} onKeyDown={stop}>
            <IconBtn icon="Trash" size={24} danger label={t("card.deleteLabel", { name: skill.name })} onClick={onDelete} />
          </span>
        )}
      </div>
      <div style={s.description}>{skill.description || "—"}</div>
      <div style={s.metaRow}>
        <span>
          {t(`source.${skill.source}`)} · {t("card.version", { version: skill.version })}
        </span>
        {imported && !skill.enabled && (
          <span style={s.vetting} title={t("card.vettingTitle")}>
            <Icon.AlertTriangle size={11} />
            {t("card.needsVetting")}
          </span>
        )}
      </div>
      <div style={s.statsRow}>
        <span style={s.agentsChip}>
          <Icon.Cpu size={12} />
          {t("card.agents", { count: skill.agents_count ?? 0 })}
        </span>
        <span title={t("card.pullFreqTitle")}>{t("card.pullFreq", { pct: percent(skill.pull_freq) })}</span>
        <span title={t("card.acceptTitle")}>{t("card.accept", { pct: percent(skill.accept_rate) })}</span>
      </div>
    </div>
  );
}
