import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Icon } from "@devdigest/ui";
import type { CiFile, CiPreview } from "@devdigest/shared";

const mono: React.CSSProperties = { fontFamily: "var(--font-mono, monospace)", fontSize: 12 };
const RUNNER_ID = "__runner__";

const panelText: React.CSSProperties = {
  ...mono,
  margin: 0,
  padding: "14px 16px",
  lineHeight: 1.6,
  whiteSpace: "pre",
  overflow: "auto",
  flex: 1,
  minHeight: 0,
  color: "var(--text-primary)",
  background: "transparent",
};

/**
 * Preview step (AC-6–AC-9): "FILES TO CREATE" on the left, code panel on the
 * right. Every file is read-only except the workflow, which is edited in place.
 * The runner bundle stays collapsed as one group.
 */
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
  const { listed, runnerFiles, runner, workflow } = useMemo(() => {
    const runnerFiles = preview.files.filter((f) => f.kind === "runner");
    const bytes = runnerFiles.reduce((n, f) => n + new TextEncoder().encode(f.contents).length, 0);
    return {
      listed: preview.files.filter((f) => f.kind !== "runner" && f.kind !== "workflow"),
      runnerFiles,
      runner: { count: runnerFiles.length, kb: Math.round(bytes / 1024) },
      workflow: preview.files.find((f) => f.kind === "workflow"),
    };
  }, [preview]);
  const [selected, setSelected] = useState<string>(workflow?.path ?? listed[0]?.path ?? RUNNER_ID);

  const selectedFile: CiFile | undefined =
    selected === RUNNER_ID ? undefined : preview.files.find((f) => f.path === selected);
  const isWorkflow = selectedFile?.kind === "workflow";
  const title = selected === RUNNER_ID ? t("runnerGroup", { count: runner.count, size: runner.kb }) : selected;

  const item = (id: string, label: string, icon: "FileText" | "Folder" = "FileText") => {
    const active = selected === id;
    const I = Icon[icon] ?? Icon.FileText;
    return (
      <li key={id}>
        <button
          type="button"
          aria-current={active ? "true" : undefined}
          onClick={() => setSelected(id)}
          style={{
            ...mono,
            width: "100%",
            display: "flex",
            gap: 8,
            alignItems: "flex-start",
            textAlign: "left",
            padding: "7px 10px",
            borderRadius: 7,
            border: "none",
            cursor: "pointer",
            wordBreak: "break-all",
            lineHeight: 1.5,
            background: active ? "var(--accent-soft, var(--bg-hover))" : "transparent",
            color: active ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <I size={13} style={{ flexShrink: 0, marginTop: 3 }} />
          <span>{label}</span>
        </button>
      </li>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {preview.notices.map((n) => (
        <div key={n} role="note" style={{ fontSize: 13, padding: "10px 12px", borderRadius: 8, background: "var(--bg-hover)" }}>
          {n}
        </div>
      ))}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(200px, 0.75fr) 1.25fr",
          border: "1px solid var(--border-strong)",
          borderRadius: 10,
          overflow: "hidden",
          height: 400,
        }}
      >
        <div style={{ borderRight: "1px solid var(--border-strong)", padding: "14px 10px", overflow: "auto" }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "var(--text-muted)",
              padding: "0 10px 10px",
            }}
          >
            {t("filesToCreate")}
          </div>
          <ul aria-label={t("filesToCreate")} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            {listed.map((f) => item(f.path, f.path))}
            {runner.count > 0 && item(RUNNER_ID, t("runnerGroup", { count: runner.count, size: runner.kb }), "Folder")}
            {workflow && item(workflow.path, workflow.path)}
          </ul>
        </div>
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, background: "var(--bg-elevated)" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              padding: "10px 14px",
              borderBottom: "1px solid var(--border-strong)",
            }}
          >
            <span style={{ ...mono, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
            {isWorkflow ? (
              <Badge icon="Edit" color="var(--accent)">{t("editable")}</Badge>
            ) : (
              <Badge>{t("readOnly")}</Badge>
            )}
          </div>
          {isWorkflow ? (
            <textarea
              aria-label={t("workflowLabel")}
              value={workflowText}
              onChange={(e) => onEditWorkflow(e.target.value)}
              spellCheck={false}
              style={{ ...panelText, border: "none", outline: "none", resize: "none" }}
            />
          ) : selectedFile ? (
            <pre aria-label={selectedFile.path} style={panelText}>
              {selectedFile.contents || " "}
            </pre>
          ) : (
            <pre aria-label={title} style={panelText}>
              {runnerFiles.map((f) => f.path).join("\n")}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
