import React from "react";
import { useTranslations } from "next-intl";
import { Badge, FormField, Toggle } from "@devdigest/ui";
import type { CiPostAs, CiTrigger } from "@devdigest/shared";
import { ALL_TRIGGERS, POST_AS_OPTIONS } from "./constants";
import { OptionCard, errorStyle } from "./OptionCard";

export function ConfigureStep({
  triggers,
  postAs,
  onToggleTrigger,
  onPostAs,
}: {
  triggers: CiTrigger[];
  postAs: CiPostAs;
  onToggleTrigger: (t: CiTrigger) => void;
  onPostAs: (p: CiPostAs) => void;
}) {
  const t = useTranslations("ci.exportWizard");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <FormField label={t("triggerLabel")}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {ALL_TRIGGERS.map((trigger) => (
            <label key={trigger} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
              <Toggle on={triggers.includes(trigger)} onChange={() => onToggleTrigger(trigger)} />
              <span style={{ fontFamily: "var(--font-mono, monospace)" }}>{t(`triggers.${trigger}`)}</span>
            </label>
          ))}
          {triggers.length === 0 && (
            <div role="alert" style={errorStyle}>
              {t("triggerRequired")}
            </div>
          )}
        </div>
      </FormField>
      <FormField label={t("postResultsLabel")}>
        <div role="radiogroup" aria-label={t("postResultsLabel")} style={{ display: "grid", gap: 8 }}>
          {POST_AS_OPTIONS.map((o) => (
            <OptionCard
              key={o.value}
              selected={postAs === o.value}
              onSelect={() => onPostAs(o.value)}
              title={t(`postAs.${o.key}`)}
              description={t(`postAsHints.${o.key}`)}
              badge={o.value === "github_review" ? <Badge>{t("recommended")}</Badge> : undefined}
            />
          ))}
        </div>
      </FormField>
      <FormField label={t("secretsTitle")}>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
          <li>{t("secrets.openrouter")}</li>
          <li>{t("secrets.githubToken")}</li>
        </ul>
      </FormField>
      <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{t("mergeHint")}</div>
    </div>
  );
}
