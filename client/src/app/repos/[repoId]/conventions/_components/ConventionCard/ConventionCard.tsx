/* ConventionCard — one extracted convention: the rule (editable), its
   category and status, the evidence snippet with a link to the file on
   GitHub, the confidence bar, and Accept / Reject. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Icon, IconBtn, ProgressBar, Textarea } from "@devdigest/ui";
import type { ConventionCandidate, ConventionStatus } from "@devdigest/shared";
import { evidenceEndLine, evidenceLabel } from "../../helpers";
import { s } from "./styles";

export function ConventionCard({
  convention: c,
  fileUrl,
  onStatus,
  onEditRule,
  busy,
}: {
  convention: ConventionCandidate;
  /** Builds the GitHub link for the evidence; omitted → plain text. */
  fileUrl?: (path: string, start?: number, end?: number) => string;
  onStatus: (status: ConventionStatus) => void;
  onEditRule: (rule: string) => void;
  busy?: boolean;
}) {
  const t = useTranslations("conventions");
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(c.rule);
  const pct = Math.round(c.confidence * 100);
  const label = evidenceLabel(c);
  // Clicking the active state again returns the card to "pending".
  const toggle = (status: ConventionStatus) => onStatus(c.status === status ? "pending" : status);
  const saveRule = () => {
    const next = draft.trim();
    if (next && next !== c.rule) onEditRule(next);
    setEditing(false);
  };

  const head = (
    <>
      <Icon.File size={12} />
      <span className="mono">{label}</span>
      {fileUrl && <Icon.ExternalLink size={11} style={{ marginLeft: "auto" }} />}
    </>
  );

  return (
    <div style={s.card(c.status)} data-testid={`convention-${c.id}`}>
      <div style={s.head}>
        <div style={s.ruleCol}>
          {editing ? (
            <div style={s.editBox}>
              <Textarea value={draft} onChange={setDraft} rows={3} />
              <div style={s.editActions}>
                <Button kind="primary" size="sm" onClick={saveRule} disabled={!draft.trim()}>
                  {t("card.save")}
                </Button>
                <Button
                  kind="ghost"
                  size="sm"
                  onClick={() => {
                    setDraft(c.rule);
                    setEditing(false);
                  }}
                >
                  {t("card.cancel")}
                </Button>
              </div>
            </div>
          ) : (
            <div style={s.rule}>
              {c.rule}{" "}
              <span style={{ display: "inline-flex", verticalAlign: "middle" }}>
                <IconBtn icon="Edit" size={24} label={t("card.edit")} onClick={() => setEditing(true)} />
              </span>
            </div>
          )}
          <div style={s.tags}>
            <Badge>{c.category}</Badge>
            {c.status === "accepted" && (
              <Badge color="var(--ok)" icon="Check">
                {t("card.accepted")}
              </Badge>
            )}
            {c.status === "rejected" && (
              <Badge color="var(--text-muted)" icon="X">
                {t("card.rejected")}
              </Badge>
            )}
          </div>
        </div>
        <div style={s.actions}>
          <Button
            kind={c.status === "accepted" ? "primary" : "secondary"}
            size="sm"
            icon="Check"
            active={c.status === "accepted"}
            aria-pressed={c.status === "accepted"}
            disabled={busy}
            onClick={() => toggle("accepted")}
          >
            {t("card.accept")}
          </Button>
          <Button
            kind={c.status === "rejected" ? "danger" : "ghost"}
            size="sm"
            icon="X"
            aria-pressed={c.status === "rejected"}
            disabled={busy}
            onClick={() => toggle("rejected")}
          >
            {t("card.reject")}
          </Button>
        </div>
      </div>

      <div style={s.evidence}>
        {fileUrl ? (
          <a
            href={fileUrl(c.evidence_path, c.evidence_line ?? undefined, evidenceEndLine(c))}
            target="_blank"
            rel="noreferrer"
            style={s.evidenceHead}
            title={t("card.openOnGitHub", { path: label })}
          >
            {head}
          </a>
        ) : (
          <div style={s.evidenceHead}>{head}</div>
        )}
        <pre className="mono" style={s.snippet}>
          {c.evidence_snippet}
        </pre>
      </div>

      <div style={s.confidenceRow}>
        <div style={s.confidenceBar}>
          <ProgressBar value={pct} />
        </div>
        <span style={s.confidenceLabel}>{t("card.confidencePct", { pct })}</span>
      </div>
    </div>
  );
}
