# mcp — engineering insights

Append-only log of non-obvious findings, written by agents via the
`engineering-insights` skill. Newest entries at the bottom of each section.
Review and prune periodically; stale entries are harmful.

## Non-obvious dependencies

- **2026-12-02** · `POST /pulls/:id/review` is fire-and-forget: it returns the run ids immediately and the review is persisted later by `executeRuns` (the `ReviewRunResponse` comment calling it "synchronous" is stale), so `run_agent_on_pr` must poll `GET /pulls/:id/runs` until `status` is `done|failed|cancelled` and then read `GET /pulls/:id/reviews` by `run_id` — evidence: `server/src/modules/reviews/service.ts:132`, `mcp/src/server.ts`
- **2026-12-02** · PRs are addressed by DevDigest uuid, not by GitHub number; the only number→id path is `GET /repos/:id/pulls`, which also syncs open PRs from GitHub on every read, so resolving a PR costs one GitHub sync — evidence: `server/src/modules/pulls/routes.ts:26`, `mcp/src/resolve.ts`

## Fixes & gotchas

- **2026-12-04** · With zod v3 the SDK converts schemas via zod-to-json-schema, which turns a check-free `z.string().nullable()` into `type: ["string","null"]`; MCP Inspector v2 flags that as a schema-portability warning. A no-op check (`.min(0)` / `.finite()`) keeps the `anyOf: [T, null]` form — use `nullableString()` / `nullableNumber()` — evidence: `mcp/src/verdict.ts`, `mcp/test/server.test.ts` ("portable schemas")

## Measured facts

- **2026-12-02** · `tools/list` of devdigest-mcp (5 tools incl. outputSchema) is 9,023 bytes ≈ 2.3k tokens by chars/4; the verdict outputSchema is the biggest part (shared by `run_agent_on_pr` and `get_findings`) — measured via a raw stdio JSON-RPC call against `dist/index.js`

## Surprises

- **2026-12-02** · Seeded reviews (`pnpm db:seed`, PR #482 of `acme/payments-api`) have `run_id: null` and no agent, so `get_findings` must not assume every review has a run; it falls back to `status: "done"` with `agent: null` — evidence: live check against the seeded API, `mcp/src/verdict.ts`
