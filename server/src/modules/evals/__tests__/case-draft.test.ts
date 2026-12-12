import { describe, it, expect } from 'vitest';
import { parseUnifiedDiff } from '../../../adapters/git/diff-parser.js';
import { buildCaseDraft, slugify, type DraftFinding } from '../case-draft.js';

const raw = [
  'diff --git a/src/config.ts b/src/config.ts',
  '--- a/src/config.ts',
  '+++ b/src/config.ts',
  '@@ -10,2 +10,3 @@',
  ' export const config = {',
  '+  stripeKey: "sk_live_x",',
  ' };',
  'diff --git a/src/other.ts b/src/other.ts',
  '--- a/src/other.ts',
  '+++ b/src/other.ts',
  '@@ -1,1 +1,2 @@',
  ' a',
  '+b',
].join('\n');
const diff = parseUnifiedDiff(raw);

const finding = (over: Partial<DraftFinding>): DraftFinding => ({
  id: 'f1', file: 'src/config.ts', startLine: 11, endLine: 11, severity: 'CRITICAL', category: 'security',
  title: 'Hardcoded Stripe secret key!', acceptedAt: null, dismissedAt: null, ...over,
});
const src = { review_id: 'r', pr_number: 7, repo: 'o/r' };

describe('case draft from a finding', () => {
  it('accepted → active must_find with the finding location; diff = only that file', () => {
    const d = buildCaseDraft(finding({ acceptedAt: new Date() }), diff, src);
    expect(d.case.status).toBe('active');
    expect(d.case.name).toBe('hardcoded-stripe-secret-key');
    expect(d.case.expectations).toEqual([
      expect.objectContaining({ kind: 'must_find', file: 'src/config.ts', start_line: 11, end_line: 11, severity: 'CRITICAL' }),
    ]);
    expect(d.case.input_diff).toContain('src/config.ts');
    expect(d.case.input_diff).not.toContain('src/other.ts');
    expect(d.source).toMatchObject({ finding_id: 'f1', finding_state: 'accepted', pr_number: 7 });
  });

  it('dismissed → draft must_not_flag (user confirms before it runs)', () => {
    const d = buildCaseDraft(finding({ dismissedAt: new Date() }), diff, src);
    expect(d.case.status).toBe('draft');
    expect(d.case.expectations[0]!.kind).toBe('must_not_flag');
  });

  it('an unjudged finding or a file gone from the diff is rejected (422)', () => {
    expect(() => buildCaseDraft(finding({}), diff, src)).toThrow(/Accept or dismiss/);
    expect(() => buildCaseDraft(finding({ acceptedAt: new Date(), file: 'gone.ts' }), diff, src)).toThrow(/no longer in the PR diff/);
  });

  it('normalizes a reversed line range and slugs odd titles', () => {
    const d = buildCaseDraft(finding({ acceptedAt: new Date(), startLine: 11, endLine: 3 }), diff, src);
    expect(d.case.expectations[0]).toMatchObject({ start_line: 11, end_line: 11 });
    expect(slugify('  ✨ ')).toBe('eval-case');
  });
});
