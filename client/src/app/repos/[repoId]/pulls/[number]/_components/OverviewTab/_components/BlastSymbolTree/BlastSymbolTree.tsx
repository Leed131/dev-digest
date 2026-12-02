/* BlastSymbolTree — one collapsible row per changed symbol that has callers:
   caller links (file:line → GitHub blob at the PR head), then endpoint chips
   and cron chips shown separately. Callers arrive ranked from the server. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Icon } from "@devdigest/ui";
import type { DownstreamImpact } from "@devdigest/shared";
import { githubBlobUrl } from "@/lib/github-urls";
import { callerLabel } from "../BlastRadiusCard/helpers";
import { s } from "./styles";

interface BlastSymbolTreeProps {
  item: DownstreamImpact;
  /** "file (kind)" of the declaration, when known. */
  declaration?: string;
  defaultOpen?: boolean;
  repoFullName: string | null;
  headSha: string | null;
}

export function BlastSymbolTree({ item, declaration, defaultOpen = false, repoFullName, headSha }: BlastSymbolTreeProps) {
  const t = useTranslations("blast");
  const [open, setOpen] = React.useState(defaultOpen);
  const Chevron = open ? Icon.ChevronDown : Icon.ChevronRight;

  return (
    <div style={s.row} data-testid="blast-symbol">
      <button type="button" style={s.head} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Chevron size={14} />
        <span className="mono" style={s.name}>
          {item.symbol}
        </span>
        {declaration && <span style={s.decl}>{declaration}</span>}
        <span style={s.spacer} />
        <span style={s.count}>{t("callerCount", { count: item.callers.length })}</span>
      </button>
      {open && (
        <div style={s.body}>
          <ul style={s.callers}>
            {item.callers.map((c, i) => (
              <li key={`${c.file}:${c.line}:${c.name}:${i}`} style={s.caller}>
                {repoFullName && headSha ? (
                  <a
                    className="mono"
                    style={s.link}
                    href={githubBlobUrl(repoFullName, headSha, c.file, c.line)}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="blast-caller-link"
                  >
                    {callerLabel(c)}
                  </a>
                ) : (
                  <span className="mono" data-testid="blast-caller-link">
                    {callerLabel(c)}
                  </span>
                )}
                {" · "}
                {c.name}
              </li>
            ))}
          </ul>
          {item.endpoints_affected.length > 0 && (
            <div data-testid="blast-endpoints">
              <div style={s.label}>{t("endpointsLabel")}</div>
              <div style={s.chips}>
                {item.endpoints_affected.map((e) => (
                  <Badge key={e} mono>
                    {e}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          {item.crons_affected.length > 0 && (
            <div data-testid="blast-crons">
              <div style={s.label}>{t("cronsLabel")}</div>
              <div style={s.chips}>
                {item.crons_affected.map((c) => (
                  <Badge key={c} mono>
                    {c}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
