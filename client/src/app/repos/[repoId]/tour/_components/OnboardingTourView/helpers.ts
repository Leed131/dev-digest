/* Pure helpers for OnboardingTourView (no React). */
import { ApiError } from "@/lib/api";
import type { OnboardingDiagram, OnboardingTour } from "@devdigest/shared";
import { SECTIONS } from "./constants";

/** "owner/repo" → "repo" (the design shows the short name in the title). */
export function repoShortName(fullName: string): string {
  const i = fullName.lastIndexOf("/");
  return i >= 0 ? fullName.slice(i + 1) : fullName;
}

/** True when the API answered 404 (unknown repo or another workspace's repo). */
export function isNotFoundError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
}


/** Coarse relative time ("2 hours ago") via Intl — no hard-coded strings. */
export function relativeTime(iso: string, now: number = Date.now()): string {
  const diffSec = Math.round((new Date(iso).getTime() - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

export type TextPart = { text: string; code: boolean };

/** Split prose on `inline code` spans (backticks); everything else is plain text. */
export function splitInlineCode(text: string): TextPart[] {
  return text
    .split(/(`[^`\n]+`)/g)
    .filter((p) => p.length > 0)
    .map((p) => (p.length > 2 && p.startsWith("`") && p.endsWith("`") ? { text: p.slice(1, -1), code: true } : { text: p, code: false }));
}

/** Group diagram nodes into left-to-right columns by their depth from the sources. */
export function diagramColumns(diagram: OnboardingDiagram): OnboardingDiagram["nodes"][] {
  const ids = new Set(diagram.nodes.map((n) => n.id));
  const edges = diagram.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  const depth = new Map(diagram.nodes.map((n) => [n.id, 0]));
  // Bounded relaxation: terminates even when the graph has cycles.
  for (let i = 0; i < diagram.nodes.length; i++) {
    let changed = false;
    for (const e of edges) {
      const next = (depth.get(e.from) ?? 0) + 1;
      if (next > (depth.get(e.to) ?? 0) && next < diagram.nodes.length) {
        depth.set(e.to, next);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const cols: OnboardingDiagram["nodes"][] = [];
  for (const n of diagram.nodes) (cols[depth.get(n.id) ?? 0] ??= []).push(n);
  return cols.filter(Boolean);
}


/** Sections to render: First tasks is hidden when it is null (skeleton statuses). */
export function visibleSections(tour: OnboardingTour) {
  return SECTIONS.filter((sec) => sec.key !== "first_tasks" || tour.sections.first_tasks.items !== null);
}
