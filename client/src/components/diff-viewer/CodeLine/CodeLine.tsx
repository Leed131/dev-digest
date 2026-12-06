/* CodeLine — one rendered diff line: gutter number, +/- sign, text, plus the
   hover "+" affordance, any anchored comment threads, and an inline composer. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SEV, type Severity } from "@devdigest/ui";
import type { FindingRecord } from "@devdigest/shared";
import {
  commentTargetFor,
  severityForLine,
  type CommentThread,
  type DiffCommentApi,
  type DiffFindingApi,
  cs,
} from "../comments";
import { type Line } from "../helpers";
import { s, lineRowFor, lineSignFor } from "../styles";
import { CommentThreadView } from "../CommentThreadView";
import { InlineComposer } from "../InlineComposer";

export function CodeLine({
  ln,
  path,
  threads,
  commenting,
  findings,
  lineFindings = [],
  allFindings = [],
  highlighted = false,
}: {
  ln: Line;
  path: string;
  threads: CommentThread[];
  commenting?: DiffCommentApi;
  /** Set only while findings are shown. */
  findings?: DiffFindingApi;
  /** Findings whose `start_line` is this line (cards render under it). */
  lineFindings?: FindingRecord[];
  /** All findings of the file (for the severity bar/label on covered lines). */
  allFindings?: FindingRecord[];
  /** Briefly marks the line a deep link scrolled to. */
  highlighted?: boolean;
}) {
  const t = useTranslations("shell");
  const [hover, setHover] = React.useState(false);
  const [composing, setComposing] = React.useState(false);

  if (ln.kind === "hunk") {
    return (
      <div className="mono" style={s.hunk}>
        {ln.text}
      </div>
    );
  }

  const sign = ln.kind === "add" ? "+" : ln.kind === "del" ? "−" : "";
  const target = commenting?.canComment ? commentTargetFor(ln) : null;
  const sev = findings && ln.kind !== "del" ? severityForLine(allFindings, ln.newNo) : null;
  const sevColor = sev ? (SEV[sev as Severity]?.c ?? SEV.INFO.c) : null;
  const showAdd = hover && !!target && !composing;

  return (
    <div
      style={cs.rowWrap}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div
        style={{
          ...lineRowFor(ln.kind),
          ...(sevColor ? { boxShadow: `inset 3px 0 0 ${sevColor}` } : {}),
          ...(highlighted ? { background: "var(--accent-bg)", outline: "1px solid var(--accent-text)" } : {}),
        }}
        data-severity={sev ?? undefined}
        data-new-line={ln.kind !== "del" && ln.newNo != null ? ln.newNo : undefined}
        data-highlighted={highlighted ? "true" : undefined}
      >
        <span className="mono tnum" style={{ ...s.lineNo, position: "relative" }}>
          {showAdd && target && (
            <button
              type="button"
              title={t("diffViewer.addComment")}
              aria-label={t("diffViewer.addComment")}
              onClick={() => setComposing(true)}
              style={cs.addBtn}
            >
              +
            </button>
          )}
          {ln.newNo ?? ln.oldNo ?? ""}
        </span>
        <span className="mono" style={lineSignFor(ln.kind)}>
          {sign}
        </span>
        <span className="mono" style={s.lineText}>
          {ln.text || " "}
        </span>
        {sev && sevColor && (
          <span style={{ ...cs.sevLabel, color: sevColor }}>{t(`diffViewer.severityLabel.${sev}`)}</span>
        )}
      </div>

      {findings && lineFindings.length > 0 && (
        <div style={cs.findingRail}>
          {lineFindings.map((f) => (
            <React.Fragment key={f.id}>{findings.renderFinding(f)}</React.Fragment>
          ))}
        </div>
      )}

      {commenting &&
        commenting.showComments &&
        threads.map((th) => (
          <CommentThreadView key={th.rootId} thread={th} commenting={commenting} path={path} />
        ))}

      {commenting && composing && target && (
        <InlineComposer
          commenting={commenting}
          path={path}
          line={target.line}
          side={target.side}
          onClose={() => setComposing(false)}
        />
      )}
    </div>
  );
}
