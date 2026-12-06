/* ProjectContextList — attach repository documents (specs/, docs/, insights/)
   to an agent or a skill by hand: checkbox = attached, drag (or ↑/↓) to
   reorder, filter by path, Preview opens the markdown in a drawer. The parent
   owns the saved `paths`; every change is reported as the whole ordered set. */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Badge, Checkbox, EmptyState, Icon, Skeleton } from "@devdigest/ui";
import type { InheritedContextDoc } from "@devdigest/shared";
import { useContextDocs } from "@/lib/hooks/project-context";
import { ContextDocPreview } from "../ContextDocPreview";
import { ContextDocTypeBadge } from "../ContextDocTypeBadge";
import { MAX_ATTACHED } from "./constants";
import { attachedPaths, buildRows, matchesFilter, moveRow, totalTokens } from "./helpers";
import { s } from "./styles";

export type ProjectContextVariant = "agent" | "skill";

export function ProjectContextList({
  repoId,
  paths,
  onChange,
  saving = false,
  variant,
  inherited = [],
}: {
  repoId: string | null;
  /** Saved attached paths, in order. */
  paths: string[];
  onChange: (paths: string[]) => void;
  saving?: boolean;
  variant: ProjectContextVariant;
  /** Documents the agent gets through its skills (agent variant, read-only). */
  inherited?: InheritedContextDoc[];
}) {
  const t = useTranslations("projectContext");
  const { data, isLoading, isError } = useContextDocs(repoId);
  const [filter, setFilter] = React.useState("");
  const [dragFrom, setDragFrom] = React.useState<number | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);

  const rows = React.useMemo(() => buildRows(data?.docs ?? [], paths), [data, paths]);
  const commit = (next: typeof rows) => onChange(attachedPaths(next));

  if (!repoId) return <EmptyState icon="FileText" title={t("noRepo")} />;
  if (isLoading) return <Skeleton height={200} />;
  if (isError || !data) return <EmptyState icon="FileText" title={t("loadError")} />;

  const attachedCount = rows.filter((r) => r.attached).length;
  const lastAttached = attachedCount - 1;
  const needle = filter.trim().toLowerCase();
  // Reordering a filtered list would swap with hidden rows, so it is off while filtering.
  const canReorder = !needle;
  const visible = rows.map((r, i) => ({ r, i })).filter(({ r }) => matchesFilter(r, needle));
  const atLimit = attachedCount >= MAX_ATTACHED;

  return (
    <div style={s.wrap}>
      <div style={s.header}>
        <h2 style={s.h2}>{t(`title.${variant}`)}</h2>
        <Badge color="var(--accent)" bg="var(--accent-bg)">
          {variant === "agent"
            ? t("count.agent", { attached: attachedCount, total: data.docs.length })
            : t("count.skill", { attached: attachedCount })}
        </Badge>
        {saving && <span style={s.saving}>{t("saving")}</span>}
        <div style={s.filter}>
          <Icon.Search size={13} style={{ color: "var(--text-muted)" }} />
          <input
            aria-label={t("filterPlaceholder")}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("filterPlaceholder")}
            style={s.filterInput}
          />
        </div>
      </div>
      <p style={s.hint}>{t(`hint.${variant}`)}</p>

      {!data.available ? (
        <EmptyState icon="FileText" title={t("unavailable")} body={data.reason ?? undefined} />
      ) : visible.length === 0 ? (
        <EmptyState icon="FileText" title={needle ? t("noMatches", { q: filter.trim() }) : t("empty")} />
      ) : (
        <div style={s.list}>
          {visible.map(({ r, i }) => (
            <div
              key={r.path}
              data-testid={`context-row-${r.path}`}
              draggable={canReorder && r.attached}
              onDragStart={() => setDragFrom(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (canReorder && dragFrom !== null && r.attached && rows[dragFrom]?.attached) {
                  commit(moveRow(rows, dragFrom, i));
                }
                setDragFrom(null);
              }}
              style={s.row(r.attached, dragFrom === i)}
            >
              <Icon.Menu size={14} style={s.grip} />
              <Checkbox
                checked={r.attached}
                onChange={(v) => {
                  if (v && atLimit) return;
                  commit(rows.map((x) => (x.path === r.path ? { ...x, attached: v } : x)));
                }}
                label={
                  <span className="mono" style={s.name(r.attached)}>
                    {r.name}
                  </span>
                }
              />
              <span className="mono" style={s.folder}>
                {r.folder ? `${r.folder}/` : ""}
              </span>
              {r.missing && <span style={s.missing}>{t("missing")}</span>}
              <span style={s.spacer} />
              <span style={s.usedBy} data-testid={`used-by-${r.path}`}>
                {t("usedBy", { count: r.usedBy })}
              </span>
              <span className="mono" style={s.usedBy}>
                {t("tokens", { count: r.tokens })}
              </span>
              <ContextDocTypeBadge type={r.type} />
              <button
                type="button"
                aria-label={t("up", { name: r.name })}
                disabled={!canReorder || !r.attached || i === 0}
                onClick={() => commit(moveRow(rows, i, i - 1))}
                style={s.moveBtn}
              >
                <Icon.ArrowUp size={12} />
              </button>
              <button
                type="button"
                aria-label={t("down", { name: r.name })}
                disabled={!canReorder || !r.attached || i >= lastAttached}
                onClick={() => commit(moveRow(rows, i, i + 1))}
                style={s.moveBtn}
              >
                <Icon.ArrowDown size={12} />
              </button>
              <button
                type="button"
                aria-label={t("previewOf", { name: r.name })}
                disabled={r.missing}
                onClick={() => setPreview(r.path)}
                style={s.smallBtn}
              >
                <Icon.Eye size={13} />
                {variant === "agent" && t("preview.open")}
              </button>
            </div>
          ))}
        </div>
      )}

      {variant === "agent" && inherited.length > 0 && (
        <>
          <div style={s.sectionLabel}>{t("inherited.title")}</div>
          <div style={s.list} data-testid="context-inherited">
            {inherited.map((d) => (
              <div key={`${d.skill_id}:${d.path}`} style={s.row(false, false)}>
                <Icon.Sparkles size={14} style={s.grip} />
                <span className="mono" style={s.name(true)}>
                  {d.path}
                </span>
                <span style={s.spacer} />
                <Badge>
                  {t("inherited.via", { skill: d.skill_name })}
                </Badge>
                <button
                  type="button"
                  aria-label={t("previewOf", { name: d.path })}
                  onClick={() => setPreview(d.path)}
                  style={s.smallBtn}
                >
                  <Icon.Eye size={13} />
                </button>
              </div>
            ))}
          </div>
          <p style={s.hint}>
            <Link href="/skills">{t("inherited.manage")}</Link>
          </p>
        </>
      )}

      {variant === "agent" && (
        <div style={s.footer}>
          <span className="mono" style={s.tokens} data-testid="context-total-tokens">
            {t("totalTokens", { count: totalTokens(rows) })}
          </span>
          <span>{t("untrustedNote")}</span>
        </div>
      )}

      {preview && <ContextDocPreview repoId={repoId} path={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
