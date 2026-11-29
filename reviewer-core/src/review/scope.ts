import type { Finding, ReviewIntent } from '@devdigest/shared';

/**
 * Intent scope filter. Runs AFTER the grounding gate and BEFORE score/verdict.
 *
 * The scope tag is model-supplied and the intent derives from untrusted text,
 * so the filter is deliberately conservative:
 *  - no intent, or confidence below MIN_SCOPE_CONFIDENCE → no filtering (fail open);
 *  - in_scope and untagged findings are always kept;
 *  - of the out_of_scope findings exactly ONE survives — the most serious
 *    CRITICAL (or security finding of at least WARNING) — with its true severity;
 *    the rest are dropped with a reason.
 */
export const MIN_SCOPE_CONFIDENCE = 0.5;

export interface ScopeResult {
  kept: Finding[];
  dropped: { finding: Finding; reason: string }[];
}

const SEVERITY_RANK: Record<Finding['severity'], number> = { CRITICAL: 3, WARNING: 2, SUGGESTION: 1 };

function isSerious(f: Finding): boolean {
  return f.severity === 'CRITICAL' || (f.category === 'security' && SEVERITY_RANK[f.severity] >= 2);
}

/** Higher = more serious: severity first, then security, then model confidence. */
function seriousness(f: Finding): number {
  return SEVERITY_RANK[f.severity] * 10 + (f.category === 'security' ? 5 : 0) + f.confidence;
}

export function applyIntentScope(
  findings: Finding[],
  intent: Pick<ReviewIntent, 'confidence'> | null | undefined,
): ScopeResult {
  if (!intent || intent.confidence < MIN_SCOPE_CONFIDENCE) return { kept: findings, dropped: [] };

  const outOfScope = findings.filter((f) => f.scope === 'out_of_scope');
  if (outOfScope.length === 0) return { kept: findings, dropped: [] };

  const serious = outOfScope.filter(isSerious);
  const keeper = serious.length
    ? serious.reduce((best, f) => (seriousness(f) > seriousness(best) ? f : best))
    : undefined;
  const suppressed = outOfScope.length - (keeper ? 1 : 0);

  const kept: Finding[] = [];
  const dropped: ScopeResult['dropped'] = [];
  for (const f of findings) {
    if (f.scope !== 'out_of_scope') kept.push(f);
    else if (f === keeper) {
      kept.push(
        suppressed > 0
          ? { ...f, rationale: `${f.rationale}\n\n(${suppressed} other out-of-scope finding${suppressed === 1 ? '' : 's'} suppressed)` }
          : f,
      );
    } else {
      dropped.push({ finding: f, reason: 'out of scope for the stated PR intent' });
    }
  }
  return { kept, dropped };
}
