/* SmartDiffGroup — one role group: sticky collapsible header (colour square,
   label, subtitle, "● N" files-with-findings counter, "N files") + its files. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import type { PrFile, SmartDiffRole } from "@devdigest/shared";
import { DiffViewer, type DiffCommentApi, type DiffFindingApi, type DiffFocus } from "@/components/diff-viewer";
import { COLLAPSED_ROLES, ROLE_COLORS } from "../../constants";
import { s } from "./styles";

export function SmartDiffGroup({
  role,
  files,
  findingFiles,
  showCounter,
  commenting,
  findings,
  focus,
}: {
  role: SmartDiffRole;
  files: PrFile[];
  /** Files in this group with at least one active finding. */
  findingFiles: number;
  /** Hidden while no review exists (empty state instead of zero counters). */
  showCounter: boolean;
  commenting: DiffCommentApi;
  findings: DiffFindingApi;
  /** Opens this group when the focused file belongs to it. */
  focus?: DiffFocus;
}) {
  const t = useTranslations("prReview");
  const hasFocus = !!focus && files.some((f) => f.path === focus.path);
  const focusNonce = focus?.nonce;
  const [open, setOpen] = React.useState(!COLLAPSED_ROLES.includes(role) || hasFocus);
  React.useEffect(() => {
    if (hasFocus) setOpen(true);
  }, [hasFocus, focusNonce]);
  return (
    <div style={s.wrap} data-testid={`group-${role}`}>
      <button
        type="button"
        style={s.header}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon.ChevronRight
          size={13}
          style={{ color: "var(--text-muted)", transform: open ? "rotate(90deg)" : "none", transition: "transform .12s" }}
        />
        <span style={s.square(ROLE_COLORS[role])} />
        <span style={s.label}>{t(`smartDiff.${role}Label`)}</span>
        <span style={s.hint}>{t(`smartDiff.${role}Hint`)}</span>
        {showCounter && findingFiles > 0 && (
          <span
            style={s.counter}
            data-testid="group-finding-count"
            title={t("smartDiff.filesWithFindings", { count: findingFiles })}
          >
            ● {findingFiles}
          </span>
        )}
        <span style={s.count}>{t("smartDiff.filesCount", { count: files.length })}</span>
      </button>
      {open && <DiffViewer files={files} commenting={commenting} findings={findings} focus={focus} />}
    </div>
  );
}
