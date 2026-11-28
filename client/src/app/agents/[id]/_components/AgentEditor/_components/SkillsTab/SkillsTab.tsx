/* SkillsTab — Agent editor → Skills. Every workspace skill as a row:
   tick = attached & enabled for this agent; drag (or ↑/↓) to reorder. Order
   = order of the "### Skill:" blocks in the assembled prompt. Each change is
   saved immediately (the whole ordered set). */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Badge, Checkbox, EmptyState, Icon, Skeleton } from "@devdigest/ui";
import type { Agent } from "@devdigest/shared";
import { SkillTypeBadge } from "@/components/skill-type-badge";
import { useAgentSkillLinks, useSetAgentSkillLinks, useSkills } from "@/lib/hooks/skills";
import { activeCount, buildRows, moveRow, toLinks, type SkillRow } from "./helpers";
import { s } from "./styles";

export function SkillsTab({ agent }: { agent: Agent }) {
  const t = useTranslations("agents");
  const { data: skills, isLoading: loadingSkills } = useSkills();
  const { data: links, isLoading: loadingLinks } = useAgentSkillLinks(agent.id);
  const setLinks = useSetAgentSkillLinks(agent.id);
  const [rows, setRows] = React.useState<SkillRow[]>([]);
  const [filter, setFilter] = React.useState("");
  const [dragFrom, setDragFrom] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (skills && links) setRows(buildRows(skills, links));
  }, [skills, links]);

  const commit = (next: SkillRow[]) => {
    setRows(next);
    // On failure (the global handler shows the toast) go back to the saved state.
    setLinks.mutate(toLinks(next), {
      onError: () => {
        if (skills && links) setRows(buildRows(skills, links));
      },
    });
  };

  if (loadingSkills || loadingLinks) return <Skeleton height={200} />;
  if ((skills ?? []).length === 0) {
    return (
      <div style={s.wrap}>
        <EmptyState icon="Sparkles" title={t("skills.empty")} />
        <div style={s.center}>
          <Link href="/skills">{t("skills.emptyCta")}</Link>
        </div>
      </div>
    );
  }

  const needle = filter.trim().toLowerCase();
  // Reordering a filtered list would swap with hidden rows, so it is off while filtering.
  const canReorder = !needle;
  const visible = rows
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => !needle || `${r.skill.name} ${r.skill.type}`.toLowerCase().includes(needle));

  return (
    <div style={s.wrap}>
      <div style={s.header}>
        <h2 style={s.h2}>{t("skills.title")}</h2>
        <Badge color="var(--accent)" bg="var(--accent-bg)">
          {t("skills.enabledCount", { enabled: activeCount(rows), total: rows.length })}
        </Badge>
        {setLinks.isPending && <span style={s.saving}>{t("skills.saving")}</span>}
        <div style={s.filter}>
          <Icon.Search size={13} style={{ color: "var(--text-muted)" }} />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("skills.filterPlaceholder")}
            style={s.filterInput}
          />
        </div>
      </div>
      <p style={s.hint}>
        {t("skills.orderHint")} <Link href="/skills">{t("skills.manage")}</Link>
      </p>
      <div style={s.list}>
        {visible.map(({ r, i }) => (
          <div
            key={r.skill.id}
            data-testid={`skill-row-${r.skill.name}`}
            draggable={canReorder}
            onDragStart={() => setDragFrom(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (canReorder && dragFrom !== null) commit(moveRow(rows, dragFrom, i));
              setDragFrom(null);
            }}
            style={s.row(r.enabled, dragFrom === i)}
          >
            <Icon.Menu size={14} style={s.grip} />
            <Checkbox
              checked={r.enabled}
              onChange={(v) => commit(rows.map((x, j) => (j === i ? { ...x, enabled: v } : x)))}
              label={
                <span className="mono" style={s.name(r.enabled)}>
                  {r.skill.name}
                </span>
              }
            />
            {!r.skill.enabled && <span style={s.globalOff}>{t("skills.globallyDisabled")}</span>}
            <span style={s.spacer} />
            <SkillTypeBadge type={r.skill.type} />
            <button
              type="button"
              aria-label={t("skills.moveUp", { name: r.skill.name })}
              disabled={!canReorder || i === 0}
              onClick={() => commit(moveRow(rows, i, i - 1))}
              style={s.moveBtn}
            >
              <Icon.ArrowUp size={12} />
            </button>
            <button
              type="button"
              aria-label={t("skills.moveDown", { name: r.skill.name })}
              disabled={!canReorder || i === rows.length - 1}
              onClick={() => commit(moveRow(rows, i, i + 1))}
              style={s.moveBtn}
            >
              <Icon.ArrowDown size={12} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
