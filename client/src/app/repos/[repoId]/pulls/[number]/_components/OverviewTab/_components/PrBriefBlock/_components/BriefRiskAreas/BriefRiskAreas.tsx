/* BriefRiskAreas — the "Risk areas" list as in the design: one compact chip per
   risk (icon by kind, coloured by severity, with the severity as screen-reader
   text; title; file:line links) and a chevron that expands the explanation. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SectionLabel, SEV, type IconName } from "@devdigest/ui";
import type { Risk } from "@devdigest/shared";
import { BriefFileLink } from "../BriefFileLink";
import { s } from "./styles";

const SEVERITY_COLOR: Record<Risk["severity"], string> = {
  high: SEV.CRITICAL.c,
  medium: SEV.WARNING.c,
  low: SEV.INFO.c,
};

/** Icon by the model's free-form `kind`; severity drives the colour. */
function kindIcon(kind: string): IconName {
  const k = kind.toLowerCase();
  if (/secur|auth|secret|inject/.test(k)) return "Shield";
  if (/depend|package|supply/.test(k)) return "Boxes";
  if (/perf|latency|n\+1/.test(k)) return "Zap";
  if (/data|migrat|schema/.test(k)) return "Database";
  if (/test/.test(k)) return "FlaskConical";
  if (/compat|break|api|contract/.test(k)) return "GitBranch";
  if (/config|env/.test(k)) return "Settings";
  return "AlertTriangle";
}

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
  const color = SEVERITY_COLOR[risk.severity];
  const KindIcon = Icon[kindIcon(risk.kind)];
  return (
    <li style={s.row} data-testid="brief-risk" data-severity={risk.severity}>
      <div style={s.chip(open)}>
        <div style={s.body}>
          <div style={s.titleLine}>
            <KindIcon size={14} style={{ color, flexShrink: 0 }} aria-hidden />
            {/* Severity as text for assistive tech; colour is not the only signal. */}
            <span style={s.srOnly}>{t(`risks.severity.${risk.severity}`)}</span>
            <span style={s.title} title={t(`risks.severity.${risk.severity}`)}>
              {risk.title}
            </span>
          </div>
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
        </div>
        <button
          type="button"
          style={s.toggle}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${open ? t("risks.collapse") : t("risks.expand")}: ${risk.title}`}
          title={open ? t("risks.collapse") : t("risks.expand")}
          onClick={() => setOpen((v) => !v)}
        >
          <Icon.ChevronDown
            size={14}
            style={{ ...s.chevron, transform: open ? "rotate(180deg)" : "none" }}
            aria-hidden
          />
        </button>
      </div>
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
