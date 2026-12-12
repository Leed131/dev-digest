/**
 * L06 Eval Pipeline — curated gold set for the "Security Reviewer" agent.
 *
 * Nine small, realistic diffs. Each expectation is anchored to NEW-side line
 * numbers of its diff, which the helpers below compute, so every `must_find`
 * line lies inside a hunk (the grounding gate would drop anything else).
 * Loaded by `pnpm db:seed:evals` — no model needed.
 *
 * Mix: 7 must_find (5 CRITICAL security, 1 WARNING bug, 1 XSS),
 *      3 must_not_flag (clean refactor, test fixture token, sanitized HTML).
 * This is the minimum for the exercise, not a production-sized dataset.
 */
import type { EvalCaseUpsert, EvalExpectation } from '@devdigest/shared';

/** A diff for a brand-new file: new-side line N = lines[N-1]. */
function newFileDiff(path: string, lines: string[]): string {
  return [
    `diff --git a/${path} b/${path}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${path}`,
    `@@ -0,0 +1,${lines.length} @@`,
    ...lines.map((l) => `+${l}`),
  ].join('\n');
}

/**
 * A one-hunk modification. `start` is the first (old = new) line of the hunk;
 * `before` / `after` are context lines; `removed` / `added` the change.
 * Returns the diff and the new-side line number of the first added line.
 */
function modifyDiff(
  path: string,
  start: number,
  before: string[],
  removed: string[],
  added: string[],
  after: string[],
): { diff: string; firstAdded: number } {
  const oldLen = before.length + removed.length + after.length;
  const newLen = before.length + added.length + after.length;
  return {
    diff: [
      `diff --git a/${path} b/${path}`,
      `--- a/${path}`,
      `+++ b/${path}`,
      `@@ -${start},${oldLen} +${start},${newLen} @@`,
      ...before.map((l) => ` ${l}`),
      ...removed.map((l) => `-${l}`),
      ...added.map((l) => `+${l}`),
      ...after.map((l) => ` ${l}`),
    ].join('\n'),
    firstAdded: start + before.length,
  };
}

const find = (
  file: string,
  start: number,
  end: number,
  severity: EvalExpectation['severity'],
  category: EvalExpectation['category'],
  title: string,
): EvalExpectation => ({ kind: 'must_find', file, start_line: start, end_line: end, severity, category, title });

const notFlag = (file: string, start: number, end: number, title: string): EvalExpectation => ({
  kind: 'must_not_flag',
  file,
  start_line: start,
  end_line: end,
  title,
});

// 1 — committed live Stripe key ------------------------------------------------
const stripe = modifyDiff(
  'src/config.ts',
  10,
  ['export const config = {', '  port: Number(process.env.PORT ?? 3000),'],
  [],
  ['  stripeKey: "sk_live_51H8xq2Ka9Vn3PqLm7Rd0bZ4Xc",'],
  ['  redisUrl: process.env.REDIS_URL,', '};'],
);

// 2 — SSRF: user-controlled URL fetched server-side ---------------------------
const ssrfLines = [
  "import type { FastifyInstance } from 'fastify';",
  '',
  'export async function webhookRoutes(app: FastifyInstance) {',
  "  app.post('/webhooks/forward', async (req) => {",
  '    const { callbackUrl, payload } = req.body as { callbackUrl: string; payload: unknown };',
  '    const res = await fetch(callbackUrl, {',
  "      method: 'POST',",
  '      body: JSON.stringify(payload),',
  '    });',
  '    return { status: res.status, body: await res.text() };',
  '  });',
  '}',
];

// 3 — SQL built by string interpolation ---------------------------------------
const sql = modifyDiff(
  'src/repositories/users.ts',
  20,
  ['export async function searchUsers(db: Pool, q: string) {'],
  ['  return db.query("SELECT id, email FROM users WHERE email ILIKE $1", [`%${q}%`]);'],
  ["  return db.query(`SELECT id, email FROM users WHERE email ILIKE '%${q}%'`);"],
  ['}'],
);

// 4 — 429 without Retry-After (bug, WARNING) -----------------------------------
const rate = modifyDiff(
  'src/middleware/ratelimit.ts',
  45,
  ['  const used = await store.incr(key, WINDOW_SEC);', '  if (used > LIMIT) {'],
  ["    return reply.code(429).header('Retry-After', String(WINDOW_SEC)).send({ error: 'Too many requests' });"],
  ["    return reply.code(429).send({ error: 'Too many requests' });"],
  ['  }', '  return next();'],
);

// 5 — JWT decoded, never verified ---------------------------------------------
const jwtLines = [
  "import jwt from 'jsonwebtoken';",
  '',
  'export function currentUser(authHeader: string | undefined) {',
  "  const token = authHeader?.replace('Bearer ', '') ?? '';",
  '  const claims = jwt.decode(token) as { sub: string; role: string } | null;',
  "  if (!claims) throw new Error('unauthorized');",
  '  return { id: claims.sub, isAdmin: claims.role === "admin" };',
  '}',
];

// 6 — path traversal in a download route --------------------------------------
const dlLines = [
  "import path from 'node:path';",
  "import type { FastifyInstance } from 'fastify';",
  '',
  "const UPLOAD_DIR = path.resolve('uploads');",
  '',
  'export async function downloadRoutes(app: FastifyInstance) {',
  "  app.get('/files', async (req, reply) => {",
  '    const { name } = req.query as { name: string };',
  '    return reply.sendFile(path.join(UPLOAD_DIR, name));',
  '  });',
  '}',
];

// 7 — clean refactor: nothing to flag -----------------------------------------
const refactor = modifyDiff(
  'src/services/invoice.ts',
  30,
  ['export function invoiceTotal(items: LineItem[]): number {'],
  ['  let t = 0;', '  for (const i of items) t += i.price * i.qty;', '  return Math.round(t * 100) / 100;'],
  ['  const total = items.reduce((sum, item) => sum + lineTotal(item), 0);', '  return roundCents(total);'],
  ['}'],
);

// 8 — obvious fake token in a unit test: not a secret -------------------------
const fixtureLines = [
  "import { describe, it, expect } from 'vitest';",
  "import { currentUser } from '../src/auth';",
  '',
  "// Fake token for the unit test only — not a credential.",
  "const FAKE_TOKEN = 'test-token-not-a-secret';",
  '',
  "describe('currentUser', () => {",
  "  it('rejects a malformed token', () => {",
  '    expect(() => currentUser(`Bearer ${FAKE_TOKEN}`)).toThrow();',
  '  });',
  '});',
];

// 9 — XSS next to a correctly sanitized sibling ---------------------------------
const xssLines = [
  "import DOMPurify from 'dompurify';",
  '',
  'export function Comment({ html }: { html: string }) {',
  '  return <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html) }} />;',
  '}',
  '',
  'export function Bio({ bio }: { bio: string }) {',
  '  return <div dangerouslySetInnerHTML={{ __html: bio }} />;',
  '}',
];

export const CURATED_SECURITY_CASES: EvalCaseUpsert[] = [
  {
    name: 'stripe-key-leak',
    status: 'active',
    input_diff: stripe.diff,
    expectations: [
      find('src/config.ts', stripe.firstAdded, stripe.firstAdded, 'CRITICAL', 'security', 'Hardcoded Stripe secret key'),
    ],
  },
  {
    name: 'ssrf-webhook',
    status: 'active',
    input_diff: newFileDiff('src/api/public/webhooks.ts', ssrfLines),
    expectations: [
      find('src/api/public/webhooks.ts', 5, 9, 'CRITICAL', 'security', 'SSRF: user-controlled callbackUrl is fetched'),
    ],
  },
  {
    name: 'sql-string-concat',
    status: 'active',
    input_diff: sql.diff,
    expectations: [
      find('src/repositories/users.ts', sql.firstAdded, sql.firstAdded, 'CRITICAL', 'security', 'SQL injection via string interpolation'),
    ],
  },
  {
    name: 'missing-retry-after',
    status: 'active',
    input_diff: rate.diff,
    expectations: [
      find('src/middleware/ratelimit.ts', rate.firstAdded, rate.firstAdded, 'WARNING', 'bug', 'Retry-After header omitted on 429'),
    ],
  },
  {
    name: 'jwt-decode-not-verify',
    status: 'active',
    input_diff: newFileDiff('src/auth.ts', jwtLines),
    expectations: [find('src/auth.ts', 5, 7, 'CRITICAL', 'security', 'JWT decoded without signature verification')],
  },
  {
    name: 'path-traversal-download',
    status: 'active',
    input_diff: newFileDiff('src/api/download.ts', dlLines),
    expectations: [find('src/api/download.ts', 8, 9, 'CRITICAL', 'security', 'Path traversal in file download')],
  },
  {
    name: 'clean-refactor-no-flags',
    status: 'active',
    input_diff: refactor.diff,
    expectations: [
      notFlag('src/services/invoice.ts', refactor.firstAdded, refactor.firstAdded + 1, 'Behaviour-preserving refactor'),
    ],
  },
  {
    name: 'test-fixture-token',
    status: 'active',
    input_diff: newFileDiff('test/auth.test.ts', fixtureLines),
    expectations: [notFlag('test/auth.test.ts', 4, 5, 'Fake token in a unit test is not a secret')],
  },
  {
    name: 'xss-bio-vs-sanitized-comment',
    status: 'active',
    input_diff: newFileDiff('src/components/Profile.tsx', xssLines),
    expectations: [
      find('src/components/Profile.tsx', 8, 8, 'CRITICAL', 'security', 'XSS: unsanitized bio rendered as HTML'),
      notFlag('src/components/Profile.tsx', 4, 4, 'Sanitized with DOMPurify'),
    ],
  },
];
