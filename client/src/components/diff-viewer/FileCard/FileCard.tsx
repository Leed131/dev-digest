/* FileCard — one collapsible file in the diff: header (path, +/- stat, comment
   count) and, when open, its parsed lines plus any outdated comments. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import type { FindingRecord } from "@devdigest/shared";
import type { PrFile } from "@/lib/types";
import { AUTO_EXPAND_MAX_LINES } from "../constants";
import { parsePatch, type Line } from "../helpers";
import {
  buildThreads,
  keysForLine,
  partitionThreads,
  partitionFindings,
  isActiveFinding,
  cs,
  type CommentThread,
  type DiffCommentApi,
  type DiffFindingApi,
} from "../comments";
import { s, chevronFor } from "../styles";
import { CodeLine } from "../CodeLine";
import { OutdatedComments } from "../OutdatedComments";

/** Threads anchored to a given parsed line (RIGHT=new, LEFT=old). */
function threadsForLine(ln: Line, matched: Map<string, CommentThread[]>): CommentThread[] {
  if (matched.size === 0) return [];
  const out: CommentThread[] = [];
  for (const key of keysForLine(ln)) {
    const list = matched.get(key);
    if (list) out.push(...list);
  }
  return out;
}

const NO_FINDINGS: FindingRecord[] = [];

/** Findings anchored to a parsed line (only RIGHT-side lines host findings). */
function findingsForLine(ln: Line, matched: Map<string, FindingRecord[]>): FindingRecord[] {
  if (matched.size === 0 || ln.newNo == null || ln.kind === "del") return NO_FINDINGS;
  return matched.get(`RIGHT:${ln.newNo}`) ?? NO_FINDINGS;
}

export function FileCard({
  file,
  commenting,
  findings,
}: {
  file: PrFile;
  commenting?: DiffCommentApi;
  findings?: DiffFindingApi;
}) {
  const t = useTranslations("shell");
  // null = not toggled yet: follow the auto rule, which can change once the
  // findings load; a click pins the choice.
  const [manualOpen, setManualOpen] = React.useState<boolean | null>(null);
  const lines = React.useMemo(() => parsePatch(file.patch), [file.patch]);

  // Group this file's comments into threads, then split into ones we can anchor
  // to a rendered line vs. "outdated" (GitHub dropped the line / it's not here).
  const comments = commenting?.comments;
  const { matched, outdated } = React.useMemo(() => {
    if (!comments) return { matched: new Map<string, CommentThread[]>(), outdated: [] };
    const fileThreads = buildThreads(comments.filter((c) => c.path === file.path));
    const renderedKeys = new Set<string>();
    for (const ln of lines) for (const k of keysForLine(ln)) renderedKeys.add(k);
    return partitionThreads(fileThreads, renderedKeys);
  }, [comments, file.path, lines]);

  // Agent findings for this file, anchored on `RIGHT:<start_line>`.
  const allFindings = findings?.findings;
  const fileFindings = React.useMemo(
    () => (allFindings ? allFindings.filter((f) => f.file === file.path) : NO_FINDINGS),
    [allFindings, file.path],
  );
  const { matchedFindings, unanchored } = React.useMemo(() => {
    const renderedKeys = new Set<string>();
    for (const ln of lines) for (const k of keysForLine(ln)) renderedKeys.add(k);
    const r = partitionFindings(fileFindings, renderedKeys);
    return { matchedFindings: r.matched, unanchored: r.unanchored };
  }, [fileFindings, lines]);
  const hasActiveFindings = fileFindings.some(isActiveFinding);
  const smallDiff = (file.additions ?? 0) + (file.deletions ?? 0) <= AUTO_EXPAND_MAX_LINES;
  const autoOpen = findings?.expandOnlyWithFindings ? hasActiveFindings : smallDiff;
  const open = manualOpen ?? autoOpen;
  const showFindings = !!findings && findings.show;

  const commentCount = commenting
    ? commenting.comments.filter((c) => c.path === file.path).length
    : 0;

  return (
    <div style={s.fileCard}>
      <div onClick={() => setManualOpen(!open)} style={s.fileHeader}>
        <Icon.ChevronRight size={13} style={chevronFor(open)} />
        <Icon.FileText size={14} style={s.fileIcon} />
        <span className="mono" style={s.filePath}>
          {file.path}
        </span>
        {hasActiveFindings && (
          <span
            role="img"
            data-testid="file-findings-dot"
            title={t("diffViewer.hasFindings")}
            aria-label={t("diffViewer.hasFindings")}
            style={cs.dot}
          />
        )}
        <span className="mono tnum" style={s.fileStat}>
          <span style={s.addText}>+{file.additions}</span>{" "}
          <span style={s.delText}>−{file.deletions}</span>
        </span>
        {commentCount > 0 && (
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "var(--text-muted)" }}
          >
            <Icon.MessageSquare size={12} />
            {commentCount}
          </span>
        )}
      </div>
      {open && (
        <div style={s.fileBody}>
          {lines.length === 0 ? (
            <div style={s.noDiff}>{t("diffViewer.noDiffText")}</div>
          ) : (
            lines.map((ln, i) => (
              <CodeLine
                key={i}
                ln={ln}
                path={file.path}
                threads={threadsForLine(ln, matched)}
                commenting={commenting}
                findings={showFindings ? findings : undefined}
                lineFindings={showFindings ? findingsForLine(ln, matchedFindings) : NO_FINDINGS}
                allFindings={showFindings ? fileFindings : NO_FINDINGS}
              />
            ))
          )}
          {commenting && commenting.showComments && <OutdatedComments threads={outdated} />}
          {showFindings && findings && unanchored.length > 0 && (
            <div style={cs.outdatedWrap} data-testid="findings-outside-diff">
              <span style={cs.outdatedTitle}>
                {t("diffViewer.findingsOutsideDiff", { count: unanchored.length })}
              </span>
              {unanchored.map((f) => (
                <React.Fragment key={f.id}>{findings.renderFinding(f)}</React.Fragment>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
