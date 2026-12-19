import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { OptionCard, errorStyle } from "./OptionCard";
import type { InstallMethod, WizardError } from "./useExportWizard";

export function InstallStep({
  repo,
  fileCount,
  method,
  onMethod,
  result,
  error,
  onZipFallback,
}: {
  repo: string;
  fileCount: number;
  method: InstallMethod;
  onMethod: (m: InstallMethod) => void;
  result: { prUrl: string | null } | null;
  error: WizardError | null;
  onZipFallback: () => void;
}) {
  const t = useTranslations("ci.exportWizard");

  if (result) {
    return (
      <div role="status" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{t("successTitle")}</div>
        <div style={{ fontSize: 13 }}>
          {result.prUrl ? t("successPrBody", { repo }) : t("successZipBody", { repo })}
        </div>
        {result.prUrl?.startsWith("https://github.com/") && (
          <a href={result.prUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: "var(--accent)" }}>
            {t("viewPr")}
          </a>
        )}
        <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
          {t("secretNote", { key: "OPENROUTER_API_KEY" })}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div role="radiogroup" aria-label={t("installMethodLabel")} style={{ display: "grid", gap: 8 }}>
        <OptionCard
          selected={method === "pr"}
          onSelect={() => onMethod("pr")}
          title={t("installCardTitle")}
          description={t("installCardBody", { repo, count: fileCount })}
        />
        <OptionCard
          selected={method === "zip"}
          onSelect={() => onMethod("zip")}
          title={t("zipCardTitle")}
          description={t("zipCardBody", { count: fileCount })}
        />
      </div>
      {error && (
        <div role="alert" style={errorStyle}>
          <div>{error.message}</div>
          {error.field === "workflow_contents" && <div>{t("editHint")}</div>}
          {error.code === "ci_github_write_failed" && (
            <div style={{ marginTop: 8 }}>
              <Button size="sm" onClick={onZipFallback}>
                {t("zipFallback")}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
