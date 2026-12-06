/* BlastSymbolTree — one collapsible row per changed symbol that has callers:
   caller links (file:line → GitHub blob at the PR head) under a guide line, then
   endpoint chips and cron chips. Callers arrive ranked from the server; long
   caller and endpoint lists are capped until "Show N more" (design). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import type { DownstreamImpact } from "@devdigest/shared";
import { githubBlobUrl } from "@/lib/github-urls";
import { callerLabel } from "../BlastRadiusCard/helpers";
import { symbolLabel } from "./helpers";
import { s } from "./styles";

/** Visible items before "Show N more" — keeps the card the height of the Intent card. */
export const CALLER_CAP = 6;
export const ENDPOINT_CAP = 4;

interface BlastSymbolTreeProps {
  item: DownstreamImpact;
  /** "file (kind)" of the declaration, shown as a tooltip. */
  declaration?: string;
  /** Symbol kind; function/method symbols get a trailing "()". */
  kind?: string;
  defaultOpen?: boolean;
  repoFullName: string | null;
  headSha: string | null;
}

export function BlastSymbolTree({ item, declaration, kind, defaultOpen = false, repoFullName, headSha }: BlastSymbolTreeProps) {
  const t = useTranslations("blast");
  const [open, setOpen] = React.useState(defaultOpen);
  const [all, setAll] = React.useState(false);
  const Chevron = open ? Icon.ChevronDown : Icon.ChevronRight;
  const callers = all ? item.callers : item.callers.slice(0, CALLER_CAP);
  const endpoints = all ? item.endpoints_affected : item.endpoints_affected.slice(0, ENDPOINT_CAP);
  const hidden = item.callers.length - callers.length + (item.endpoints_affected.length - endpoints.length);
  const cappable = item.callers.length > CALLER_CAP || item.endpoints_affected.length > ENDPOINT_CAP;

  return (
    <div data-testid="blast-symbol">
      <button type="button" style={s.head} aria-expanded={open} title={declaration} onClick={() => setOpen((o) => !o)}>
        <span style={s.chevron}>
          <Chevron size={14} />
        </span>
        <span style={s.symbolIcon}>
          <Icon.Code size={14} />
        </span>
        <span className="mono" style={s.name}>
          {symbolLabel(item.symbol, kind)}
        </span>
        <span style={s.spacer} />
        <span style={s.count}>{t("callerCount", { count: item.callers.length })}</span>
      </button>
      {open && (
        <div style={s.body}>
          <ul style={s.callers}>
            {callers.map((c, i) => (
              <li key={`${c.file}:${c.line}:${c.name}:${i}`} style={s.caller}>
                <Icon.CornerDownRight size={13} />
                {repoFullName && headSha ? (
                  <a
                    className="mono"
                    style={s.link}
                    href={githubBlobUrl(repoFullName, headSha, c.file, c.line)}
                    title={c.name}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="blast-caller-link"
                  >
                    {callerLabel(c)}
                  </a>
                ) : (
                  <span className="mono" title={c.name} data-testid="blast-caller-link">
                    {callerLabel(c)}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {item.endpoints_affected.length > 0 && (
            <div style={s.chips} aria-label={t("endpointsLabel")} data-testid="blast-endpoints">
              {endpoints.map((e) => (
                <span key={e} className="mono" style={s.endpointChip}>
                  <Icon.Globe size={12} />
                  {e}
                </span>
              ))}
            </div>
          )}
          {cappable && (
            <button type="button" style={s.more} onClick={() => setAll((v) => !v)} data-testid="blast-show-more">
              {all ? t("showLess") : t("showMore", { count: hidden })}
            </button>
          )}
          {item.crons_affected.length > 0 && (
            <div style={s.chips} aria-label={t("cronsLabel")} data-testid="blast-crons">
              {item.crons_affected.map((c) => (
                <span key={c} className="mono" style={s.cronChip}>
                  <Icon.Clock size={12} />
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
