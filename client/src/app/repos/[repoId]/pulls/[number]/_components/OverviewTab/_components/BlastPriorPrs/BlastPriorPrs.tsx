/* BlastPriorPrs — collapsible "Prior PRs touching these files" block at the
   bottom of the Blast radius card. Data comes from GET /pulls/:id/history
   (GitHub, no LLM); it renders nothing while loading, and an "empty" line when
   no earlier merged PR touched the changed files. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import { usePrHistory } from "@/lib/hooks/blast";
import { githubPrUrl } from "@/lib/github-urls";
import { TOUCHED_SHOWN } from "./constants";
import { s } from "./styles";

interface BlastPriorPrsProps {
  prId: string;
  repoFullName: string | null;
}

export function BlastPriorPrs({ prId, repoFullName }: BlastPriorPrsProps) {
  const t = useTranslations("blast");
  const { data, isLoading } = usePrHistory(prId);
  const [open, setOpen] = React.useState(false);
  const items = data?.history ?? [];
  if (isLoading || !data) return null;

  return (
    <div style={s.box} data-testid="blast-prior-prs">
      <button type="button" style={s.head} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span style={s.icon}>
          <Icon.History size={15} />
        </span>
        <span>{t("priorPrs.title")}</span>
        <span style={s.count}>{items.length}</span>
        <span style={s.spacer} />
        <span style={s.chevron(open)}>
          <Icon.ChevronDown size={15} />
        </span>
      </button>
      {open && items.length === 0 && <p style={s.empty}>{t("priorPrs.empty")}</p>}
      {open && items.length > 0 && (
        <ul style={s.list}>
          {items.map((h) => (
            <li key={h.pr_number} style={s.item} data-testid="blast-prior-pr">
              <div style={s.titleRow}>
                {repoFullName ? (
                  <a
                    className="mono"
                    style={s.number}
                    href={githubPrUrl(repoFullName, h.pr_number)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    #{h.pr_number}
                  </a>
                ) : (
                  <span className="mono">#{h.pr_number}</span>
                )}
                <span style={s.title}>{h.title}</span>
              </div>
              <div style={s.meta}>
                <span style={s.avatar} aria-hidden>
                  {h.author.charAt(0)}
                </span>
                {t("priorPrs.by", { author: h.author, date: h.merged_at.slice(0, 10) })}
              </div>
              {h.files_overlap.length > 0 && (
                <p style={s.notes}>
                  {t("priorPrs.touched", {
                    files: h.files_overlap.slice(0, TOUCHED_SHOWN).join(", "),
                    more: Math.max(0, h.files_overlap.length - TOUCHED_SHOWN),
                  })}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
