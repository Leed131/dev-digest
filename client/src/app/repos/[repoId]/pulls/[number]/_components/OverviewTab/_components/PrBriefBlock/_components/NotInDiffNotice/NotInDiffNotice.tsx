/* NotInDiffNotice — shown instead of navigating when a brief file (e.g. a
   blast-radius caller) is not part of this PR's diff: says so and links to the
   file on GitHub, pinned to the PR head so the line numbers stay accurate. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { githubBlobUrl } from "@/lib/github-urls";
import { s } from "./styles";

export function NotInDiffNotice({
  file,
  startLine,
  endLine,
  repoFullName,
  headSha,
}: {
  file: string;
  startLine?: number | null;
  endLine?: number | null;
  repoFullName: string | null;
  headSha: string | null;
}) {
  const t = useTranslations("brief");
  const href =
    repoFullName && headSha
      ? githubBlobUrl(repoFullName, headSha, file, startLine ?? undefined, endLine ?? undefined)
      : null;
  return (
    <span role="status" style={s.notice} data-testid="not-in-diff-notice">
      <span>{t("notInDiff.text")}</span>
      {href && (
        <a href={href} target="_blank" rel="noopener noreferrer" style={s.link}>
          {t("notInDiff.github")}
        </a>
      )}
    </span>
  );
}
