/* BriefFileLink — a `file:line` chip. A file in the PR diff opens in Files
   changed (onOpenFile); any other file (a blast-radius caller) does not
   navigate and shows NotInDiffNotice with a GitHub link instead. Long paths
   are cut with an ellipsis visually; the full text stays in the DOM + title. */
"use client";

import React from "react";
import { NotInDiffNotice } from "../NotInDiffNotice";
import { formatRef } from "../../helpers";
import { s } from "./styles";

export function BriefFileLink({
  file,
  startLine,
  endLine,
  inDiff,
  repoFullName,
  headSha,
  onOpenFile,
  ariaLabel,
}: {
  file: string;
  startLine?: number | null;
  endLine?: number | null;
  /** Whether `file` is one of the PR's changed files. */
  inDiff: boolean;
  repoFullName: string | null;
  headSha: string | null;
  onOpenFile?: (path: string, line?: number) => void;
  ariaLabel?: string;
}) {
  const [showNotice, setShowNotice] = React.useState(false);
  const label = formatRef(file, startLine, endLine);
  const handleClick = () => {
    if (inDiff) onOpenFile?.(file, startLine ?? undefined);
    else setShowNotice((v) => !v);
  };
  return (
    <span style={s.wrap}>
      <button
        type="button"
        className="mono"
        style={s.link}
        title={label}
        aria-label={ariaLabel}
        onClick={handleClick}
      >
        {label}
      </button>
      {showNotice && !inDiff && (
        <NotInDiffNotice
          file={file}
          startLine={startLine}
          endLine={endLine}
          repoFullName={repoFullName}
          headSha={headSha}
        />
      )}
    </span>
  );
}
