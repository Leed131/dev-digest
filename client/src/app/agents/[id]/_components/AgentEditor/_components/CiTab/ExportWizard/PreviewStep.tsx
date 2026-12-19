import React, { useMemo } from "react";
import { useTranslations } from "next-intl";
import { Badge, SectionLabel, Textarea } from "@devdigest/ui";
import type { CiPreview } from "@devdigest/shared";

const mono: React.CSSProperties = { fontFamily: "var(--font-mono, monospace)", fontSize: 12 };

export function PreviewStep({
  preview,
  workflowText,
  onEditWorkflow,
}: {
  preview: CiPreview;
  workflowText: string;
  onEditWorkflow: (text: string) => void;
}) {
  const t = useTranslations("ci.exportWizard");
  const { listed, runner } = useMemo(() => {
    const runnerFiles = preview.files.filter((f) => f.kind === "runner");
    const bytes = runnerFiles.reduce((n, f) => n + new TextEncoder().encode(f.contents).length, 0);
    return {
      listed: preview.files.filter((f) => f.kind !== "runner" && f.kind !== "workflow"),
      runner: { count: runnerFiles.length, kb: Math.round(bytes / 1024) },
    };
  }, [preview]);
  const workflow = preview.files.find((f) => f.kind === "workflow");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {preview.notices.map((n) => (
        <div key={n} role="note" style={{ fontSize: 13, padding: "10px 12px", borderRadius: 8, background: "var(--bg-hover)" }}>
          {n}
        </div>
      ))}
      <SectionLabel>{t("filesToCreate")}</SectionLabel>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {listed.map((f) => (
          <li key={f.path} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={mono}>{f.path}</span>
            <Badge>{t("readOnly")}</Badge>
          </li>
        ))}
        <li style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={mono}>{t("runnerGroup", { count: runner.count, size: runner.kb })}</span>
          <Badge>{t("readOnly")}</Badge>
        </li>
        {workflow && (
          <li style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={mono}>{workflow.path}</span>
            <Badge color="var(--accent)">{t("editable")}</Badge>
          </li>
        )}
      </ul>
      {workflow && (
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {t("workflowLabel")} · {t("editable")}
          </span>
          <Textarea value={workflowText} onChange={onEditWorkflow} rows={16} mono />
        </label>
      )}
    </div>
  );
}
