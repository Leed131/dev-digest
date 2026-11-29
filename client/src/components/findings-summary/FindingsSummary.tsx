"use client";

/* FindingsSummary — colored icon + count per severity (zero levels hidden) and,
   on hover/focus, a popover "N findings …" listing the findings, most severe
   first (severity icon, title, category, file:line, confidence, rationale
   excerpt). Used by the PR timeline rows and the PR list FINDINGS column.

   The popover is `position: fixed` so it is not clipped by scrolling/overflow
   containers (the PR list card hides overflow); it opens below the icons, or
   above when there is no room, and closes when the PAGE scrolls (scrolling the
   popover's own list keeps it open).

   Hover shows the list; clicking an icon pins it (no navigation) until an
   outside click or Escape. Only clicking a finding calls `onOpen` (with that
   finding, so the caller can deep-link to it). */

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SEV } from "@devdigest/ui";
import type { FindingRecord, Severity } from "@devdigest/shared";
import { s } from "./styles";

/** Severity levels with an icon, in display order. */
export const SUMMARY_LEVELS: readonly Severity[] = ["CRITICAL", "WARNING", "SUGGESTION"];

const ORDER: Record<string, number> = { CRITICAL: 0, WARNING: 1, SUGGESTION: 2, INFO: 3 };
const POPOVER_WIDTH = 380;
const POPOVER_MAX_HEIGHT = 420;
const CLOSE_DELAY_MS = 120;

/** Findings sorted most severe first (stable within a level). */
export function bySeverity(findings: readonly FindingRecord[]): FindingRecord[] {
  return [...findings].sort((a, b) => (ORDER[a.severity] ?? 9) - (ORDER[b.severity] ?? 9));
}

/** Per-severity counts of a findings list. */
export function severityCounts(findings: readonly FindingRecord[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of findings) out[f.severity] = (out[f.severity] ?? 0) + 1;
  return out;
}

export function hasSeverityCounts(counts: Record<string, number> | null | undefined): boolean {
  return !!counts && SUMMARY_LEVELS.some((l) => (counts[l] ?? 0) > 0);
}

export function FindingsSummary({
  counts,
  findings,
  heading,
  onHover,
  onOpen,
}: {
  counts: Record<string, number>;
  /** Findings for the popover; `undefined` while they are still loading. */
  findings: FindingRecord[] | undefined;
  /** Popover heading, e.g. "5 findings in this run". */
  heading: string;
  /** Fired when the popover opens (lazy-load findings here). */
  onHover?: () => void;
  /** Finding click (navigate to that finding). Icon clicks only pin the popover. Both stop propagation so a clickable parent row does not fire. */
  onOpen?: (finding: FindingRecord) => void;
}) {
  const t = useTranslations("prReview");
  const ref = React.useRef<HTMLDivElement>(null);
  const popRef = React.useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = React.useState(false);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pos, setPos] = React.useState<{ top?: number; bottom?: number; left: number } | null>(null);

  const show = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (pos) return;
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - POPOVER_WIDTH - 8));
    const roomBelow = window.innerHeight - r.bottom;
    setPos(
      roomBelow >= Math.min(POPOVER_MAX_HEIGHT, 240) || roomBelow >= r.top
        ? { top: r.bottom + 2, left }
        : { bottom: window.innerHeight - r.top + 2, left },
    );
    onHover?.();
  };
  const hide = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (pinned) return;
    closeTimer.current = setTimeout(() => setPos(null), CLOSE_DELAY_MS);
  };

  React.useEffect(() => {
    if (!pos) return;
    const close = () => {
      setPos(null);
      setPinned(false);
    };
    // Capture-phase so a scrolling container also closes it — but not the
    // popover's own list, which the reader scrolls to see every finding.
    const onScroll = (e: Event) => {
      if (popRef.current && e.target instanceof Node && popRef.current.contains(e.target)) return;
      close();
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && e.target instanceof Node && ref.current.contains(e.target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pos]);
  React.useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  // Icon: pin / unpin the list; never navigates (and never lets the row navigate).
  const togglePin = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (pinned) {
      setPinned(false);
      setPos(null);
      return;
    }
    show();
    setPinned(true);
  };
  // Finding: the only place that navigates.
  const open = (f: FindingRecord) => (e: React.MouseEvent) => {
    e.stopPropagation();
    setPinned(false);
    setPos(null);
    onOpen?.(f);
  };
  const label = (level: Severity, count: number) =>
    t("runStatus.severityCount", { count, level: t(`panel.severity.${level}`) });
  const sorted = findings ? bySeverity(findings) : undefined;

  return (
    <div
      ref={ref}
      style={s.wrap}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hide();
      }}
    >
      {SUMMARY_LEVELS.map((level) => {
        const n = counts[level] ?? 0;
        if (n === 0) return null;
        const sev = SEV[level];
        const I = Icon[sev.icon];
        return (
          <button
            key={level}
            type="button"
            data-testid={`timeline-severity-${level}`}
            aria-label={label(level, n)}
            aria-expanded={!!pos}
            onClick={togglePin}
            style={s.count(sev.c)}
          >
            <I size={12} />
            {n}
          </button>
        );
      })}
      {pos && (
        <div
          ref={popRef}
          role="dialog"
          aria-label={heading}
          style={{ ...s.popover, ...pos }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={s.popoverHead}>
            <Icon.FileText size={12} />
            {heading}
          </div>
          {!sorted ? (
            <div style={s.loading}>{t("runStatus.loadingFindings")}</div>
          ) : (
            sorted.map((f) => {
              const sev = SEV[f.severity] ?? SEV.INFO;
              const I = Icon[sev.icon];
              return (
                <button key={f.id} type="button" onClick={open(f)} style={s.item} data-testid="timeline-finding">
                  <div style={s.itemTitleRow}>
                    <I size={13} style={{ color: sev.c, flexShrink: 0 }} />
                    <span style={s.itemTitle}>{f.title}</span>
                    <span style={s.category}>{f.category}</span>
                  </div>
                  <div className="mono" style={s.location}>
                    {f.file}:{f.start_line} · {Math.round(f.confidence * 100)}% conf
                  </div>
                  <div style={s.rationale}>{f.rationale}</div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
