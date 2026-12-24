import { z } from 'zod';
import type { Period } from './aggregate.js';
import { DAY_MS, DEFAULT_PERIOD_DAYS, MAX_PERIOD_DAYS } from './constants.js';

/**
 * Period of a request: `?days=30` (rolling, ends now) or `?from=…&to=…` (ISO
 * instants, half-open). Nothing given = the default rolling window.
 */
export const PeriodQuery = z
  .object({
    days: z.coerce.number().int().min(1).max(MAX_PERIOD_DAYS).optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
  })
  .superRefine((q, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    if ((q.from === undefined) !== (q.to === undefined)) return fail('from and to must be given together');
    if (q.from === undefined || q.to === undefined) return;
    if (q.days !== undefined) return fail('Use either days or from/to, not both');
    const span = Date.parse(q.to) - Date.parse(q.from);
    if (span <= 0) return fail('from must be before to');
    // One spare day: a range of local calendar days can be an hour longer across a DST change.
    if (span > (MAX_PERIOD_DAYS + 1) * DAY_MS) return fail(`A period can be at most ${MAX_PERIOD_DAYS} days`);
  });
export type PeriodQuery = z.infer<typeof PeriodQuery>;

export function resolvePeriod(q: PeriodQuery, now: Date): Period {
  if (q.from !== undefined && q.to !== undefined) {
    const from = new Date(q.from);
    const to = new Date(q.to);
    // A range that includes today ends now, so the preceding window is equally long.
    return { from, to: from < now && to > now ? now : to };
  }
  return { from: new Date(now.getTime() - (q.days ?? DEFAULT_PERIOD_DAYS) * DAY_MS), to: now };
}
