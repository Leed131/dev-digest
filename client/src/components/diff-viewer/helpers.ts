/** Pure helpers for the DiffViewer. */
import { HUNK_HEADER_RE } from "./constants";

export interface Line {
  kind: "add" | "del" | "ctx" | "hunk";
  text: string;
  oldNo?: number;
  newNo?: number;
}

/** Parse unified-diff patch text into renderable lines with old/new line numbers. */
export function parsePatch(patch: string | null | undefined): Line[] {
  if (!patch) return [];
  const out: Line[] = [];
  let oldNo = 0;
  let newNo = 0;
  for (const raw of patch.split("\n")) {
    if (raw.startsWith("@@")) {
      const m = raw.match(HUNK_HEADER_RE);
      if (m) {
        oldNo = parseInt(m[1]!, 10);
        newNo = parseInt(m[2]!, 10);
      }
      out.push({ kind: "hunk", text: raw });
    } else if (raw.startsWith("+")) {
      out.push({ kind: "add", text: raw.slice(1), newNo });
      newNo++;
    } else if (raw.startsWith("-")) {
      out.push({ kind: "del", text: raw.slice(1), oldNo });
      oldNo++;
    } else {
      out.push({ kind: "ctx", text: raw.slice(raw.startsWith(" ") ? 1 : 0), oldNo, newNo });
      oldNo++;
      newNo++;
    }
  }
  return out;
}

/** Ask the viewer to open `path` and scroll to `line` (right-side number). */
export interface DiffFocus {
  path: string;
  /** Null = just open the file (no line known). */
  line: number | null;
  /** Fresh per request, so a second click on the same target scrolls again. */
  nonce: number;
}

/** A line further than this from the requested one is not "near" it. */
export const FOCUS_NEAREST_MAX_DISTANCE = 20;

/**
 * The right-side line number to scroll to for a requested `line`:
 * the exact add/context line, else the nearest add/context line within
 * FOCUS_NEAREST_MAX_DISTANCE, else null (= top of the file).
 */
export function resolveFocusLine(lines: Line[], line: number | null | undefined): number | null {
  if (line == null || !Number.isFinite(line)) return null;
  let best: number | null = null;
  let bestDist = Infinity;
  for (const ln of lines) {
    if ((ln.kind !== "add" && ln.kind !== "ctx") || ln.newNo == null) continue;
    const dist = Math.abs(ln.newNo - line);
    if (dist === 0) return ln.newNo;
    if (dist < bestDist) {
      best = ln.newNo;
      bestDist = dist;
    }
  }
  return best != null && bestDist <= FOCUS_NEAREST_MAX_DISTANCE ? best : null;
}
