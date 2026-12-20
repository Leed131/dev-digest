import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, Icon } from "@devdigest/ui";
import type { CiInstallation, CiRunStatus } from "@devdigest/shared";
import { safeGithubUrl } from "@/components/ci-runs-table";

const STATUS_COLOR: Record<CiRunStatus, string> = {
  succeeded: "var(--success, #3fb950)",
  no_findings: "var(--success, #3fb950)",
  failed: "var(--danger, #d14343)",
  running: "var(--accent)",
};

const card: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "14px 16px",
  borderRadius: 10,
  border: "1px solid var(--border-strong)",
  background: "var(--bg-surface)",
};

/** CI deployment rows (export-0-ci-tab): one card per installation + a dashed "Add repository" row. */
export function InstallationsTable({
  installations,
  onAdd,
}: {
  installations: CiInstallation[];
  onAdd?: () => void;
}) {
  const t = useTranslations("ciRuns.tab");
  const ts = useTranslations("ciRuns.table.statuses");
  const format = useFormatter();
  return (
    <ul aria-label={t("deploymentTitle")} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      {installations.map((i) => {
        const pr = safeGithubUrl(i.pr_url);
        const status = i.last_run_status
          ? { label: ts(i.last_run_status), color: STATUS_COLOR[i.last_run_status] }
          : {
              label: i.install_method === "pr" && pr ? t("prAwaiting") : t("noRuns"),
              color: "var(--text-secondary)",
            };
        const when = i.last_activity_at ?? i.installed_at;
        return (
          <li key={i.id} style={{ ...card, flexWrap: "wrap" }}>
            <Icon.GitBranch size={15} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
              <span style={{ fontFamily: "var(--font-mono, monospace)", fontSize: 14, fontWeight: 600 }}>{i.repo}</span>
              {i.config_changed_since_export && (
                <span role="note" style={{ fontSize: 12, color: "var(--warn, #b7791f)" }}>
                  {t("configChanged", { version: i.workflow_version })}
                </span>
              )}
            </div>
            {pr && (
              <a href={pr} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "var(--accent)" }}>
                {t("viewPr")}
              </a>
            )}
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{`v${i.workflow_version}`}</span>
            <Badge icon="Workflow">{t(`targets.${i.target_type}`)}</Badge>
            <Badge dot color={status.color}>{status.label}</Badge>
            <span style={{ fontSize: 12, color: "var(--text-muted)", minWidth: 56, textAlign: "right" }}>
              {when ? format.relativeTime(new Date(when)) : "—"}
            </span>
          </li>
        );
      })}
      {onAdd && (
        <li>
          <button
            type="button"
            onClick={onAdd}
            style={{
              ...card,
              width: "100%",
              justifyContent: "center",
              border: "1px dashed var(--border-strong)",
              background: "transparent",
              color: "var(--text-secondary)",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            <Icon.Plus size={15} />
            {t("addRepository")}
          </button>
        </li>
      )}
    </ul>
  );
}
