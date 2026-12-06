/* BriefReviewFocus — "Review focus — read these first": `file:line — reason`
   rows; the mono link opens the line in Files changed (or explains that the
   file is not in the diff). Hidden when the brief has no focus items. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SectionLabel } from "@devdigest/ui";
import type { ReviewFocusItem } from "@devdigest/shared";
import { BriefFileLink } from "../BriefFileLink";
import { s } from "./styles";

export function BriefReviewFocus({
  items,
  prPaths,
  repoFullName,
  headSha,
  onOpenFile,
}: {
  items: ReviewFocusItem[];
  prPaths: ReadonlySet<string>;
  repoFullName: string | null;
  headSha: string | null;
  onOpenFile?: (path: string, line?: number) => void;
}) {
  const t = useTranslations("brief");
  if (items.length === 0) return null;
  return (
    <section style={s.card} data-testid="brief-focus">
      <SectionLabel icon="ListChecks">
        {t("focus.title")} <span style={s.count}>{items.length}</span>
      </SectionLabel>
      <ul style={s.list}>
        {items.map((item, i) => (
          <li key={`${item.file}:${item.line}:${i}`} style={s.row} data-testid="brief-focus-item">
            <BriefFileLink
              file={item.file}
              startLine={item.line}
              inDiff={prPaths.has(item.file)}
              repoFullName={repoFullName}
              headSha={headSha}
              onOpenFile={onOpenFile}
              ariaLabel={t("focus.open", { file: item.file, line: item.line })}
            />
            <span style={s.reason}>— {item.reason}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
