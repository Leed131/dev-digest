import React from "react";
import { useTranslations } from "next-intl";
import { Badge, FormField, Icon, Toggle } from "@devdigest/ui";
import type { CiPostAs, CiTrigger } from "@devdigest/shared";
import { ALL_TRIGGERS, POST_AS_OPTIONS } from "./constants";
import { OptionCard, errorStyle } from "./OptionCard";

/** Secrets the generated workflow reads (static: the studio cannot see repo secrets). */
const SECRETS = [
  { name: "OPENROUTER_API_KEY", key: "openrouter", ready: false },
  { name: "GITHUB_TOKEN", key: "githubToken", ready: true },
] as const;

const secretCell = (row: number): React.CSSProperties => ({
  padding: "10px 12px",
  fontSize: 13,
  borderTop: row === 0 ? "none" : "1px solid var(--border-strong)",
});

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
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, border: "1px solid var(--border-strong)", borderRadius: 8 }}>
            <tbody>
              {SECRETS.map((s, i) => (
                <tr key={s.name}>
                  <td style={{ ...secretCell(i), fontFamily: "var(--font-mono, monospace)", fontWeight: 700, whiteSpace: "nowrap" }}>{s.name}</td>
                  <td style={{ ...secretCell(i), color: "var(--text-secondary)" }}>{t(`secrets.${s.key}`)}</td>
                  <td style={{ ...secretCell(i), textAlign: "right" }}>
                    {s.ready ? (
                      <Badge dot color="var(--success, #3fb950)">{t("secretsReady")}</Badge>
                    ) : (
                      <Badge dot color="var(--warn, #d29922)">{t("secretsToAdd")}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{t("secretsFooter")}</div>
        </div>
      </FormField>
      <div role="note" style={{ display: "flex", gap: 10, fontSize: 13, color: "var(--text-secondary)", padding: "12px 14px", border: "1px solid var(--border-strong)", borderRadius: 8 }}>
        <Icon.Info size={14} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>{t.rich("mergeHint", { b: (chunks) => <strong style={{ color: "var(--text-primary)" }}>{chunks}</strong> })}</span>
      </div>
    </div>
  );
}
