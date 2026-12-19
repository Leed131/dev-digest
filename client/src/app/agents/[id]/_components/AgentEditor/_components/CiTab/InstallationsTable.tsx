import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import type { CiInstallation } from "@devdigest/shared";
import { safeGithubUrl } from "@/components/ci-runs-table";

const th: React.CSSProperties = { textAlign: "left", padding: "8px 10px", fontSize: 12, color: "var(--text-muted)", fontWeight: 600 };
const td: React.CSSProperties = { padding: "8px 10px", fontSize: 13, borderTop: "1px solid var(--border)", verticalAlign: "top" };

export function InstallationsTable({ installations }: { installations: CiInstallation[] }) {
  const t = useTranslations("ciRuns.tab");
  const ts = useTranslations("ciRuns.table.statuses");
  return (
    <table style={{ width: "100%", borderCollapse: "collapse" }}>
      <thead>
        <tr>
          <th style={th}>{t("repo")}</th>
          <th style={th}>{t("target")}</th>
          <th style={th}>{t("method")}</th>
          <th style={th}>{t("version")}</th>
          <th style={th}>{t("status")}</th>
          <th style={th}>{t("lastActivity")}</th>
          <th style={th}>{t("pr")}</th>
        </tr>
      </thead>
      <tbody>
        {installations.map((i) => {
          const pr = safeGithubUrl(i.pr_url);
          const status = i.last_run_status
            ? ts(i.last_run_status)
            : i.install_method === "pr" && pr
              ? t("prAwaiting")
              : t("noRuns");
          return (
            <tr key={i.id}>
              <td style={{ ...td, fontFamily: "var(--font-mono, monospace)" }}>
                {i.repo}
                {i.config_changed_since_export && (
                  <div role="note" style={{ fontFamily: "inherit", fontSize: 12, color: "var(--warn, #b7791f)" }}>
                    {t("configChanged", { version: i.workflow_version })}
                  </div>
                )}
              </td>
              <td style={td}>
                <Badge>{t(`targets.${i.target_type}`)}</Badge>
              </td>
              <td style={td}>{t(`methods.${i.install_method}`)}</td>
              <td style={td}>{`v${i.workflow_version}`}</td>
              <td style={td}>{status}</td>
              <td style={td}>{i.last_activity_at ? new Date(i.last_activity_at).toLocaleString() : "—"}</td>
              <td style={td}>
                {pr ? (
                  <a href={pr} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>
                    {t("viewPr")}
                  </a>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
