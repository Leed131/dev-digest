"use client";

/* RunFindingsSummary — the findings part of a Timeline run row: a colored icon
   + count per severity, and on hover a popover listing the run's findings
   (severity icon, title, category, file:line, confidence, rationale excerpt).
   Clicking an icon or a finding jumps to the run's review below. */

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SEV } from "@devdigest/ui";
import type { FindingRecord, Severity } from "@devdigest/shared";
import { countBySeverity, visibleFindings } from "../FindingsPanel/helpers";
import { SEVERITY_LEVELS } from "../FindingsPanel/constants";
import { s } from "./styles";

export function RunFindingsSummary({
  findings,
  onOpen,
}: {
  findings: FindingRecord[];
  /** Jump to this run's review (icon or finding click). */
  onOpen?: () => void;
}) {
  const t = useTranslations("prReview");
  const [open, setOpen] = React.useState(false);
  const counts = countBySeverity(findings);
  const sorted = visibleFindings(findings, false);
  const label = (level: Severity, count: number) =>
    t("runStatus.severityCount", { count, level: t(`panel.severity.${level}`) });

  return (
    <div
      style={s.wrap}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      {SEVERITY_LEVELS.map((level) => {
        if (counts[level] === 0) return null;
        const sev = SEV[level];
        const I = Icon[sev.icon];
        return (
          <button
            key={level}
            type="button"
            data-testid={`timeline-severity-${level}`}
            aria-label={label(level, counts[level])}
            onClick={onOpen}
            style={s.count(sev.c)}
          >
            <I size={12} />
            {counts[level]}
          </button>
        );
      })}
      {open && (
        <div role="dialog" aria-label={t("runStatus.findingsInRun", { count: sorted.length })} style={s.popover}>
          <div style={s.popoverHead}>
            <Icon.FileText size={12} />
            {t("runStatus.findingsInRun", { count: sorted.length })}
          </div>
          {sorted.map((f) => {
            const sev = SEV[f.severity] ?? SEV.INFO;
            const I = Icon[sev.icon];
            return (
              <button key={f.id} type="button" onClick={onOpen} style={s.item} data-testid="timeline-finding">
                <div style={s.itemTitleRow}>
                  <I size={13} style={{ color: sev.c, flexShrink: 0 }} />
                  <span style={s.itemTitle}>{f.title}</span>
                  <span style={s.category}>{f.category}</span>
                </div>
                <div className="mono" style={s.location}>
                  {f.file}:{f.start_line} · {Math.round(f.confidence * 100)}% conf
                </div>
                <div style={s.rationale}>{f.rationale}</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
