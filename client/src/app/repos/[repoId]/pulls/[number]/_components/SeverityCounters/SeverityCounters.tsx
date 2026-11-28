/* SeverityCounters — "1 CRITICAL · 3 WARNING · 1 SUGGESTION" row above a run's
   finding list. Pure UI over counts computed by the parent from findings it
   already has: clicking a pill only changes local filter state (no request). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { Severity } from "@devdigest/shared";
import { SEVERITY_LEVELS } from "../FindingsPanel/constants";
import { s } from "./styles";

export function SeverityCounters({
  counts,
  active,
  onChange,
}: {
  counts: Record<Severity, number>;
  /** The level the list is filtered by, or null when no severity filter is on. */
  active: Severity | null;
  /** Called with the clicked level, or null when the active level is clicked again. */
  onChange: (level: Severity | null) => void;
}) {
  const t = useTranslations("prReview");
  // Levels with no findings are hidden (per design), except the active one so
  // the filter can always be cleared (e.g. after "Hide low confidence" empties it).
  const levels = SEVERITY_LEVELS.filter((l) => counts[l] > 0 || l === active);
  if (levels.length === 0) return null;

  return (
    <div role="group" aria-label={t("panel.severityFilter")} style={s.row}>
      {levels.map((level) => {
        const state = active === level ? "active" : active ? "muted" : "idle";
        return (
          <button
            key={level}
            type="button"
            data-testid={`severity-counter-${level}`}
            data-state={state}
            aria-pressed={active === level}
            onClick={() => onChange(active === level ? null : level)}
            style={s.pill(level, state)}
          >
            {t("panel.severityCount", { count: counts[level], level: t(`panel.severity.${level}`) })}
          </button>
        );
      })}
    </div>
  );
}
