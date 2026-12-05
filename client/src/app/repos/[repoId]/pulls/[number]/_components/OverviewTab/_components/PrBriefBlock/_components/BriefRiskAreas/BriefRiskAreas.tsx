/* BriefRiskAreas — the "Risk areas" list: one expandable row per risk
   (severity icon + severity text so colour is not the only signal, title, file
   chips; the explanation shows on expand). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SectionLabel, SEV, type IconName } from "@devdigest/ui";
import type { Risk } from "@devdigest/shared";
import { BriefFileLink } from "../BriefFileLink";
import { s } from "./styles";

const SEVERITY_STYLE: Record<Risk["severity"], { color: string; icon: IconName }> = {
  high: { color: SEV.CRITICAL.c, icon: "AlertOctagon" },
  medium: { color: SEV.WARNING.c, icon: "AlertTriangle" },
  low: { color: SEV.INFO.c, icon: "Info" },
};

function RiskRow({
  risk,
  prPaths,
  repoFullName,
  headSha,
  onOpenFile,
}: {
  risk: Risk;
  prPaths: ReadonlySet<string>;
  repoFullName: string | null;
  headSha: string | null;
  onOpenFile?: (path: string, line?: number) => void;
}) {
  const t = useTranslations("brief");
  const [open, setOpen] = React.useState(false);
  const panelId = React.useId();
  const sev = SEVERITY_STYLE[risk.severity];
  const SevIcon = Icon[sev.icon];
  return (
    <li style={s.row} data-testid="brief-risk" data-severity={risk.severity}>
      <button
        type="button"
        style={s.head}
        aria-expanded={open}
        aria-controls={panelId}
        title={open ? t("risks.collapse") : t("risks.expand")}
        onClick={() => setOpen((v) => !v)}
      >
        <SevIcon size={14} style={{ color: sev.color, flexShrink: 0 }} aria-hidden />
        <span style={{ ...s.sev, color: sev.color }}>{t(`risks.severity.${risk.severity}`)}</span>
        <span style={s.title}>{risk.title}</span>
        <Icon.ChevronDown
          size={14}
          style={{ ...s.chevron, transform: open ? "rotate(180deg)" : "none" }}
          aria-hidden
        />
      </button>
      {risk.file_refs.length > 0 && (
        <div style={s.refs}>
          {risk.file_refs.map((ref, i) => (
            <BriefFileLink
              key={`${ref.file}:${ref.start_line ?? ""}:${i}`}
              file={ref.file}
              startLine={ref.start_line}
              endLine={ref.end_line}
              inDiff={prPaths.has(ref.file)}
              repoFullName={repoFullName}
              headSha={headSha}
              onOpenFile={onOpenFile}
            />
          ))}
        </div>
      )}
      {open && (
        <p id={panelId} style={s.explanation}>
          {risk.explanation}
        </p>
      )}
    </li>
  );
}

export function BriefRiskAreas({
  risks,
  prPaths,
  repoFullName,
  headSha,
  onOpenFile,
}: {
  risks: Risk[];
  /** Paths of the PR's changed files; other files do not navigate. */
  prPaths: ReadonlySet<string>;
  repoFullName: string | null;
  headSha: string | null;
  onOpenFile?: (path: string, line?: number) => void;
}) {
  const t = useTranslations("brief");
  return (
    <section style={s.wrap} data-testid="brief-risks">
      <SectionLabel icon="AlertTriangle">{t("risks.title")}</SectionLabel>
      {risks.length === 0 ? (
        <span style={s.none}>{t("risks.none")}</span>
      ) : (
        <ul style={s.list}>
          {risks.map((risk, i) => (
            <RiskRow
              key={`${risk.title}:${i}`}
              risk={risk}
              prPaths={prPaths}
              repoFullName={repoFullName}
              headSha={headSha}
              onOpenFile={onOpenFile}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
