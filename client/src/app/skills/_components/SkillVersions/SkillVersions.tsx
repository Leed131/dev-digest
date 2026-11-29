/* SkillVersions — the skill's "Versions" tab: every saved body, newest first.
   Diff compares a version with the current body (the current row compares
   with the version before it). Restore saves the old body as a NEW version,
   so history is never rewritten and runs stay reproducible against the exact
   text they used. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, ErrorState, Skeleton } from "@devdigest/ui";
import type { Skill, SkillVersion } from "@devdigest/shared";
import { useRestoreSkillVersion, useSkillVersions } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { diffStats, foldUnchanged, lineDiff } from "./helpers";
import { s } from "./styles";

export function SkillVersions({ skill }: { skill: Skill }) {
  const t = useTranslations("skills");
  const toast = useToast();
  const { data: versions, isLoading, isError, refetch } = useSkillVersions(skill.id);
  const restore = useRestoreSkillVersion(skill.id);
  const [open, setOpen] = React.useState<number | null>(null);

  if (isError) return <ErrorState title={t("versions.loadError")} onRetry={() => refetch()} />;
  if (isLoading || !versions) return <Skeleton height={120} />;

  const current = versions.find((v) => v.current) ?? versions[0];
  /** What a row is compared with: the current body, or (for the current row) the version before it. */
  const baseFor = (v: SkillVersion, i: number): { before: string; after: string; label: string } | null => {
    if (!v.current) return { before: v.body, after: current!.body, label: t("versions.diffVsCurrent", { version: v.version, current: current!.version }) };
    const prev = versions[i + 1];
    return prev ? { before: prev.body, after: v.body, label: t("versions.diffVsPrev", { version: v.version, prev: prev.version }) } : null;
  };

  const doRestore = (v: SkillVersion) => {
    if (!window.confirm(t("versions.restoreConfirm", { version: v.version, next: skill.version + 1 }))) return;
    restore.mutate(v.version, {
      onSuccess: (sk) => {
        setOpen(null);
        toast.success(t("versions.restoredToast", { version: v.version, next: sk.version }));
      },
    });
  };

  return (
    <div style={s.wrap}>
      <div style={s.titleRow}>
        <h2 style={s.h2}>{t("versions.title")}</h2>
        <Badge mono>{t("versions.count", { count: versions.length })}</Badge>
      </div>
      <p style={s.hint}>{t("versions.hint")}</p>
      <div style={s.list} data-testid="skill-versions">
        {versions.map((v, i) => {
          const base = baseFor(v, i);
          const diff = open === v.version && base ? lineDiff(base.before, base.after) : null;
          const stats = diff ? diffStats(diff) : null;
          return (
            <div key={v.version} style={s.row} data-testid={`skill-version-${v.version}`}>
              <div style={s.rowHead}>
                <span className="mono" style={s.version}>{`v${v.version}`}</span>
                {v.current && (
                  <span style={s.current}>
                    <span style={s.dot} />
                    {t("versions.current")}
                  </span>
                )}
                {v.created_at && <span style={s.date}>{new Date(v.created_at).toLocaleString()}</span>}
                <div style={s.actions}>
                  {base && (
                    <Button
                      kind="ghost"
                      size="sm"
                      aria-expanded={open === v.version}
                      aria-label={t("versions.diffLabel", { version: v.version })}
                      onClick={() => setOpen(open === v.version ? null : v.version)}
                    >
                      {t("versions.diff")}
                    </Button>
                  )}
                  {!v.current && (
                    <Button
                      kind="secondary"
                      size="sm"
                      aria-label={t("versions.restoreLabel", { version: v.version })}
                      onClick={() => doRestore(v)}
                      disabled={restore.isPending}
                    >
                      {t("versions.restore")}
                    </Button>
                  )}
                </div>
              </div>
              {diff && stats && base && (
                <div style={s.diff} data-testid={`skill-version-diff-${v.version}`}>
                  <div style={s.diffMeta}>
                    {base.label} · {t("versions.stats", stats)}
                  </div>
                  {stats.added + stats.removed === 0 ? (
                    <div style={s.diffMeta}>{t("versions.same")}</div>
                  ) : (
                    foldUnchanged(diff).map((l, k) =>
                      l.kind === "fold" ? (
                        <div key={k} style={s.fold}>
                          {t("versions.folded", { count: l.count })}
                        </div>
                      ) : (
                        <div key={k} className="mono" style={s.line(l.kind)}>
                          {l.kind === "add" ? "+ " : l.kind === "del" ? "- " : "  "}
                          {l.text}
                        </div>
                      ),
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
