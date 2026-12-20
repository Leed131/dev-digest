"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import type { CiRun } from "@devdigest/shared";
import { safeGithubUrl } from "./safeGithubUrl";

const STATUS_COLOR: Record<string, string> = {
  succeeded: "var(--warn, #b7791f)",
  no_findings: "var(--ok, #2f855a)",
  failed: "var(--danger, #d14343)",
  running: "var(--accent)",
};

const th: React.CSSProperties = { textAlign: "left", padding: "8px 10px", fontSize: 12, color: "var(--text-muted)", fontWeight: 600 };
const td: React.CSSProperties = { padding: "8px 10px", fontSize: 13, borderTop: "1px solid var(--border)", verticalAlign: "top" };

/** Shared CI runs table (CI Runs page + agent CI tab). Plain-text rendering only. */
export function CiRunsTable({ runs, showAgent = true }: { runs: CiRun[]; showAgent?: boolean }) {
  const t = useTranslations("ciRuns.table");
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={th}>{t("time")}</th>
            <th style={th}>{t("pr")}</th>
            <th style={th}>{t("repo")}</th>
            {showAgent && <th style={th}>{t("agent")}</th>}
            <th style={th}>{t("status")}</th>
            <th style={th}>{t("findings")}</th>
            <th style={th}>{t("cost")}</th>
            <th style={th}>{t("duration")}</th>
            <th style={th}>{t("actions")}</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => {
            const url = safeGithubUrl(run.github_url);
            const status = run.status ?? "running";
            return (
              <tr key={run.id}>
                <td style={td}>{run.ran_at ? new Date(run.ran_at).toLocaleString() : "—"}</td>
                <td style={td}>
                  {run.pr_number !== null ? `#${run.pr_number}` : "—"}
                  {run.pr_title ? <div style={{ color: "var(--text-secondary)" }}>{run.pr_title}</div> : null}
                </td>
                <td style={{ ...td, fontFamily: "var(--font-mono, monospace)" }}>{run.repo}</td>
                {showAgent && <td style={td}>{run.agent ?? t("deletedAgent")}</td>}
                <td style={td}>
                  <Badge color={STATUS_COLOR[status] ?? "var(--text-secondary)"} dot>
                    {t(`statuses.${status}`)}
                  </Badge>
                  {run.verdict ? <div style={{ fontSize: 12 }}>{t(`verdicts.${run.verdict}`)}</div> : null}
                  {run.failure_reason ? (
                    <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{run.failure_reason}</div>
                  ) : null}
                </td>
                <td style={td}>
                  {run.findings_count !== null
                    ? t("counts", {
                        critical: run.critical ?? 0,
                        warning: run.warning ?? 0,
                        suggestion: run.suggestion ?? 0,
                      })
                    : "—"}
                </td>
                <td style={td}>{run.cost_usd !== null ? `$${run.cost_usd.toFixed(4)}` : "—"}</td>
                <td style={td}>{run.duration_s != null ? `${run.duration_s.toFixed(1)}s` : "—"}</td>
                <td style={td}>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>
                      {t("openActions")}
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
    </div>
  );
}
