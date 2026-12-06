import { describe, expect, it } from 'vitest';
import { PrBrief as ServerPrBrief, PrBriefRecord } from '../src/vendor/shared/contracts/brief.js';
import { PrBrief as ClientPrBrief } from '../../client/src/vendor/shared/contracts/brief.js';

const brief = {
  summary: 'Adds rate limiting to public endpoints to prevent abuse.',
  risks: [
    {
      kind: 'security',
      title: 'Auth surface touched',
      explanation: 'The limiter runs before auth.',
      severity: 'high',
      file_refs: [{ file: 'src/middleware/ratelimit.ts', start_line: 12, end_line: 18 }],
    },
  ],
  review_focus: [{ file: 'src/config.ts', line: 12, reason: 'Secret committed in plaintext' }],
  intent: null,
  blast: null,
  missing: [{ item: 'intent', reason: 'not_detected' }],
};

describe('PrBrief contract (both vendored copies)', () => {
  it('AC-20: server and client copies parse summary and review_focus', () => {
    expect(ServerPrBrief.parse(brief).review_focus[0]!.line).toBe(12);
    expect(ClientPrBrief.parse(brief).summary).toContain('rate limiting');
  });

  it('AC-5: a risk without a file reference is rejected', () => {
    const bad = { ...brief, risks: [{ ...brief.risks[0], file_refs: [] }] };
    expect(ServerPrBrief.safeParse(bad).success).toBe(false);
  });

  it('AC-6: a focus item without a line is rejected', () => {
    const bad = { ...brief, review_focus: [{ file: 'src/config.ts', reason: 'x' }] };
    expect(ServerPrBrief.safeParse(bad).success).toBe(false);
  });

  it('AC-22: the record carries head_sha, model, tokens, cost and stale', () => {
    const rec = PrBriefRecord.parse({
      ...brief,
      version: 1,
      head_sha: 'abc',
      generated_at: new Date().toISOString(),
      model: 'm',
      provider: 'openrouter',
      tokens_in: 10,
      tokens_out: 5,
      cost_usd: null,
      input_tokens: 9,
      pr_id: 'p',
      stale: false,
    });
    expect(rec.cost_usd).toBeNull();
  });
});
