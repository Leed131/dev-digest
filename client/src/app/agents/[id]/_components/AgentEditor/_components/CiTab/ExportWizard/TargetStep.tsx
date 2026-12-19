import React from "react";
import { useTranslations } from "next-intl";
import { Badge, FormField, SelectInput } from "@devdigest/ui";
import { TARGETS } from "./constants";
import { OptionCard, errorStyle } from "./OptionCard";
import type { WizardError } from "./useExportWizard";

export function TargetStep({
  repo,
  repoOptions,
  onRepo,
  error,
}: {
  repo: string;
  repoOptions: string[];
  onRepo: (repo: string) => void;
  error: WizardError | null;
}) {
  const t = useTranslations("ci.exportWizard");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <FormField label={t("targetLabel")}>
        <div role="radiogroup" aria-label={t("targetLabel")} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {TARGETS.map((target) => (
            <OptionCard
              key={target.key}
              selected={target.key === "gha"}
              disabled={!target.enabled}
              onSelect={() => {}}
              title={t(`targets.${target.key}`)}
              description={t(`targets.${target.key}Desc`)}
              badge={
                target.enabled ? (
                  <Badge>{t("recommended")}</Badge>
                ) : (
                  <Badge>{t("comingSoon")}</Badge>
                )
              }
            />
          ))}
        </div>
      </FormField>
      <FormField label={t("repoLabel")} hint={t("repoHint")}>
        {repoOptions.length > 0 ? (
          <SelectInput value={repo} onChange={onRepo} options={repoOptions} />
        ) : (
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{t("noRepos")}</div>
        )}
      </FormField>
      {error && (
        <div role="alert" style={errorStyle}>
          {error.message}
        </div>
      )}
    </div>
  );
}
