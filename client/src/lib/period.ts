/* period.ts — the reporting period shared by Agent Performance and the agent
   Stats tab. It lives in the page URL, so a reload keeps it and "View" can open
   Stats for exactly the same period. */

export type Period =
  | { kind: "days"; days: 1 | 30 }
  /** Inclusive local calendar days, YYYY-MM-DD. */
  | { kind: "custom"; from: string; to: string };

export const DEFAULT_PERIOD: Period = { kind: "days", days: 30 };

export const MAX_RANGE_DAYS = 366;

const DAY_MS = 86_400_000;

/** Local midnight of a YYYY-MM-DD date, or null when it is not a real date. */
export function parseLocalDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

export function toDateInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export type RangeError = "incomplete" | "reversed" | "future" | "tooLong";

export function validateRange(from: string, to: string, now: Date): RangeError | null {
  const start = parseLocalDate(from);
  const end = parseLocalDate(to);
  if (!start || !end) return "incomplete";
  if (start > end) return "reversed";
  if (start > now) return "future";
  if (Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1 > MAX_RANGE_DAYS) return "tooLong";
  return null;
}

/** Read `?period=`; anything missing or malformed falls back to the default. */
export function parsePeriod(params: Pick<URLSearchParams, "get">): Period {
  const kind = params.get("period");
  if (kind === "1d") return { kind: "days", days: 1 };
  if (kind === "custom") {
    const from = params.get("from") ?? "";
    const to = params.get("to") ?? "";
    if (validateRange(from, to, new Date()) === null) return { kind: "custom", from, to };
  }
  return DEFAULT_PERIOD;
}

/** Write the period into page params, leaving the other params alone. */
export function withPeriod(params: URLSearchParams, period: Period): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete("from");
  next.delete("to");
  if (period.kind === "days") {
    next.set("period", `${period.days}d`);
  } else {
    next.set("period", "custom");
    next.set("from", period.from);
    next.set("to", period.to);
  }
  return next;
}

/** Query string of the API request: rolling days, or [from 00:00, day after `to` 00:00) local time. */
export function periodQuery(period: Period): string {
  if (period.kind === "days") return `days=${period.days}`;
  const from = parseLocalDate(period.from)!;
  const to = parseLocalDate(period.to)!;
  to.setDate(to.getDate() + 1);
  return new URLSearchParams({ from: from.toISOString(), to: to.toISOString() }).toString();
}
