# Implementation Plan: Multi-Agent Review

## Overview

Let a reviewer run any subset of agents (1–8) on a PR in one request, have them execute
**concurrently** after the shared diff/intent pre-work, group the resulting agent runs into one
persisted **multi-agent run**, and compare them on a new repo-scoped **Multi-Agent Review** page
(Configure step, Columns / Tabs modes, deterministic "Where agents disagree" grouping, the existing
Run Trace drawer reused). Sourced from `specs/2026-12-19-multi-agent-review.md`
(SPEC-2026-12-19-multi-agent-review, status approved, all open questions resolved to the defaults
written in the spec). This is worktree **A** of the A/B fan-out; A merges first.

## Execution mode

**multi-agent (parallel), capped at 3 implementers** — the user asked for the minimum number of
implementers (max 3, 5 only in an emergency). The work naturally splits into one server "write path +
contracts" task that everything depends on, then two disjoint parallel tasks (server read API ‖ client
UI). Peak concurrency is 2. Run with `run-plan plan:docs/plans/2026-12-19-multi-agent-review.md max-fix:2`.

```mermaid
flowchart LR
  T1["T1 · server: contracts x2 + schema + migration 0012 + trigger/executor"] --> T2["T2 · server: multi-agent read module + estimates"]
  T1 --> T3["T3 · client: picker + Multi-Agent Review page + nav"]
  T2 --> G["Gate: architecture-reviewer ‖ plan-verifier"]
  T3 --> G
  G --> F["Fix loop ≤2 iterations, ≤2 fix implementers each"]
```

**Workflow constraints for this run (from the user):**
- Implementers **do not write tests**. They keep the existing suites green and typecheck clean. Spec
  ACs whose "observable" names a test are verified by code evidence in the gate (see Testing strategy);
  test authoring is a later, separate step.
- Fix loop: at most **2 iterations** and at most **2 fix implementers per iteration** (one server
  group, one client group).

## Requirements (verified)

Restated from the spec's acceptance criteria (AC-1..AC-57), grouped. Every group maps to a task.

- **R1 — PR-page picker (AC-1..AC-8):** replace "Run all / single agent" with a multi-select
  "Pick agents to run" listing every agent (enabled preselected, disabled unselected with hint), per-agent
  duration hint or "no history", button label rules (0 → disabled "Select an agent", 1 → "Run <name>",
  ≥2 → "Run multi-agent review (N)"), one request with `agentIds`, live status as today, a "Compare in
  Multi-Agent Review" link after a ≥2-agent run (stay on PR page), keep merged warning + "Configure
  agents…", disable while in flight. UI cap of 8 selected. → **T3**
- **R2 — Configure run (AC-9..AC-17):** sidebar item "Multi-Agent Review" (WORKSPACE, shortcut `g m`),
  page shows Configure when no run id in URL; open-PR selector; "Pick a pull request first" empty state;
  agent checkbox cards (name, description, model, "duration · cost" or "no history", Select all / Clear
  all); estimate line `≈ {max avg duration}s · ${sum avg cost} · parallel fan-out`, "· N without history",
  "No estimate yet"; run → one request → navigate to results; up to 10 recent multi-runs for the PR;
  "Configure run" on results pre-fills PR + agents. → **T3** (nav entry, page), **T2** (list + estimates API)
- **R3 — Trigger / grouping / concurrency (AC-18..AC-25):** `{agentIds}` creates exactly one
  multi-agent run + one linked agent run per id and returns ids before any agent finishes; 400
  `invalid_run_request` on empty / >8 / duplicates / mixed forms, no rows; 404 on unknown/foreign agent,
  no rows; legacy forms unchanged with `multi_agent_run_id: null`; agents execute concurrently after
  diff+intent load once; per-agent failure isolated; pre-work failure fails all; per-agent trace isolation
  and unchanged pipeline gates. → **T1**
- **R4 — Read API (AC-26..AC-31):** `MultiAgentRun` by id with PR info, columns (ordered by
  case-insensitive agent name, then run id), totals (count, max duration, sum of non-null cost or null),
  fully attributed findings, groups; 404 for unknown/foreign; list ≤10 newest-first for a PR. → **T2**
- **R5 — Cross-agent grouping (AC-32..AC-37):** pure, deterministic, LLM-free, order-independent
  union-find grouping (same file, ranges overlap after ±3 widening, same category OR title-token
  Jaccard ≥ 0.3, transitive); one take per **done** column (most severe finding, note ≤140 chars, or
  "ignored"); non-done columns excluded; conflict = any "ignored" or differing flagged severities; groups
  sorted by file, start line, title. → **T2**
- **R6 — Results page (AC-38..AC-53):** URL carries the multi-run id and survives reload; header
  (PR #/title, "N agents · parallel · {s}s · ${c}", Columns/Tabs switch default Columns, "Configure run");
  Columns mode (status labels, duration/cost, score, live SSE update + refetch ≤2 s after terminal, 5 s
  polling fallback, findings list, "View trace", failure reason, horizontal scroll >5 columns min 220 px);
  Tabs mode (tab per agent with score, summary card, full finding cards, Accept/Dismiss via existing API,
  disabled Learn / Turn-into-eval-case with tooltip); "View trace" opens the **same** RunTraceDrawer
  (Live log while running, Trace when terminal; replay already supported); "Where agents disagree" block
  with takes, "Show only conflicts" toggle (default off), empty messages, "Needs at least two completed
  agents to compare". → **T3**
- **R7 — Estimates (AC-54..AC-55):** per workspace agent: sample size, avg duration, avg non-null cost
  over its last 5 `status='done'`, `source='local'` runs (any PR); nulls when empty; no LLM/GitHub call.
  → **T2**
- **R8 — Attribution & no regression (AC-56..AC-57):** nullable `agent_runs.multi_agent_run_id`
  (null for legacy/CI runs); findings stay attributed via review → agent + run; multi-run agent runs
  appear in PR run history/timeline/accordion unchanged. → **T1** (schema, no change to existing reads)
- **R9 — Non-functional:** workspace-scoped reads, route-boundary validation, existing rate limit
  unchanged, i18n via message files, keyboard-operable controls with text status labels, LLM text rendered
  as plain text. → all tasks' Acceptance
- **R10 — Shared-file rules (spec "Shared files & merge order"):** contract changes land in **both**
  vendored copies; `server/src/modules/index.ts` and `client/src/vendor/ui/nav.ts` are one-line additive
  edits; migration generated (0012), never hand-edited; B's symbols/paths untouched. → **T1, T2, T3**

## Simplicity verdict on the spec (requested review)

The spec's mechanisms are genuinely small and reuse what exists; **no AC needs to be cut**. Verified
against the code:

| Spec mechanism | Actual cost in code |
|---|---|
| Concurrency (AC-22/23) | `run-executor.ts` `for … of jobs` → `Promise.allSettled(jobs.map(…))`; `runOneAgent` already persists its own failure/cancel and never throws past the loop's catch. |
| Per-agent trace isolation (AC-25) | Already true: `RunLogger.forRun(runId)` publishes only to its own run; nothing to build. |
| One link column (AC-56) | One nullable FK column + index on `agent_runs`; `multi_agent_runs` table already exists. |
| Trigger (AC-18..21) | Extend `resolveTargets` + `runReview`; no new endpoint. |
| Grouping (AC-32..37) | One pure ~120-line function. |
| Estimates (AC-54) | One SQL query (window function) — no modelling. |
| Drawer reuse (AC-48/49) | Existing `RunTraceDrawer` already supports `running` → Live log default and SSE replay. |
| Contracts | Amended shapes are **unused anywhere** today (grep: no consumers), so changing them is free. |

Implementation-level simplifications this plan applies (these do not change the spec's scope):
1. **Do not relocate the Run Trace drawer.** Import it in place from
   `@/app/repos/[repoId]/pulls/[number]/_components/RunTraceDrawer` (and `FindingCard` likewise). The
   spec allows relocation but does not require it; moving 12 files + a test with deep relative paths is
   pure churn. AC-48's "single shared implementation imported by both pages" is still met.
2. **`AgentColumnFinding = FindingRecord.extend({ agent_id, run_id })`** instead of hand-listing the
   widened fields — gives the exact "full persisted finding" shape and lets Tabs mode reuse the PR page's
   `FindingCard` unchanged.
3. **Live status = per-running-column `useRunEvents([runId])` + query `refetchInterval: 5000` while any
   column is running.** No SSE-closure detection code: the interval *is* the AC-42 fallback, and the
   per-column stream ending triggers the ≤2 s refetch (AC-41).
4. **"Queued" label** (AC-40) is derived client-side: status `running` and no SSE event received yet for
   that run. There is no server-side queued state and none is added.
5. **No e2e flow** (spec marks it optional) and no new streaming channel.
6. **Keep the existing `RunReviewDropdown` export name, its trigger label "Run Review", and put all new
   data hooks inside the popover panel** so the existing smoke test (`RunReviewDropdown.test.tsx`, which
   mocks only `useAgents`/`useRunReview` and `useRouter`) stays green without editing tests.

If anything is to be cut for cost later, the cheapest-to-drop ACs are AC-16/AC-17 (recent runs list,
pre-fill from results) and AC-44 (horizontal scroll) — but each is < 30 lines, so the plan keeps them.

## Open questions & recommendations

- Q: `agent_id` for a column whose agent was later deleted (`agent_runs.agent_id` is `ON DELETE SET NULL`)
  — the existing contract has `agent_id: z.string()`. → **default:** make `agent_id` **nullable** in
  `AgentColumn`, `AgentColumnFinding` and `ConflictTake`; `agent_name` = `"Deleted agent"` (spec edge
  case). Additive-in-spirit, flagged here because it slightly widens the spec's listed shape.
- Q: Rerun route response (`POST /reviews/:id/rerun`) — should it carry `multi_agent_run_id`? →
  **default:** yes, always `null` (keeps `ReviewRunResponse` consistent).
- Q: Server typecheck baseline is **already red**: 9 pre-existing `TS18048` errors in
  `server/src/modules/reviews/repository/run.repo.severity.test.ts`. → **default:** treat those 9 as the
  baseline; acceptance = "no new typecheck errors"; implementers must not "fix" that test file (tests are
  out of scope for this run). Recommend a separate one-line fix PR.
- Q: Docker daemon is not available in this cloud run → integration tests (`*.it.test.ts`) and
  `pnpm db:migrate` cannot run here. → **default:** generate the migration (no DB needed), run unit tests
  + typecheck; integration tests + migrate run locally before merge (spec's verification list).
- Rec: Stage the multi-agent run + agent runs creation inside one `db.transaction` only if trivial in the
  repository; validation happens before any insert anyway, so AC-19/AC-20 hold without it.
- Rec: After this run, schedule a separate `test-writer` pass for the test-named observables (grouping
  unit tests, estimate formula, route 400/404, component tests). Not part of this workflow by design.

## Affected modules & contracts

- **server / reviews** — trigger accepts `agentIds`, creates + links the multi-agent run, executes jobs
  concurrently. (T1)
- **server / db** — `agent_runs.multi_agent_run_id` (nullable FK → `multi_agent_runs.id`
  `ON DELETE SET NULL`, indexed); migration `0012_*`. (T1)
- **server / multi-agent (new module)** — read API, list API, estimates API, pure grouping. (T2)
- **client** — PR-page picker, new `/repos/[repoId]/multi-agent` page, hooks, messages, nav entry. (T3)
- **reviewer-core** — **no change** (must stay typecheck-green).
- **e2e** — no change.
- **Contracts (existing files amended, both copies — explicit callout):**
  - `contracts/observability.ts` — amend `AgentColumnFinding`, `AgentColumn`, `ConflictTake`, `Conflict`,
    `MultiAgentRun`; add `RunEstimate`, `RunEstimatesResponse`, `MultiAgentRunSummary`; fix header
    comment (no `POST /pulls/:id/multi-agent-run` endpoint).
  - `contracts/platform.ts` — `RunRequest` gains `agentIds: z.array(z.string()).optional()`.
  - `contracts/review-api.ts` — `ReviewRunResponse` gains `multi_agent_run_id: z.string().nullable()`.
  - Breaking-change audit: none of the amended symbols has a consumer today except `ReviewRunResponse`
    (used as a type in `client/src/lib/hooks/reviews.ts` — additive field). No new contract files → no
    barrel edits. B's symbols (`eval-ci.ts`, any CI/export symbol) untouched.

## Architecture changes

**API surface (the contract between T2 and T3 — both must use exactly these):**

| Method & path | Module | Response contract |
|---|---|---|
| `POST /pulls/:id/review` body `{agentId}` \| `{all:true}` \| `{agentIds:string[]}` | reviews (T1) | `ReviewRunResponse` (+ `multi_agent_run_id`) |
| `GET /multi-agent-runs/:id` | multi-agent (T2) | `MultiAgentRun` |
| `GET /pulls/:id/multi-agent-runs` | multi-agent (T2) | `MultiAgentRunSummary[]` (≤10, newest first) |
| `GET /run-estimates` | multi-agent (T2) | `RunEstimatesResponse` |

**Contract shapes (T1 writes them; T2/T3 consume):**
- `AgentColumnFinding = FindingRecord.extend({ agent_id: z.string().nullable(), run_id: z.string() })`
  (import `FindingRecord` from `./review-api.js` in server copy, `./review-api` in client copy).
- `AgentColumn`: existing fields; `agent_id: z.string().nullable()`;
  `status: z.enum(['running','done','failed','cancelled'])`; `error: z.string().nullable()`.
- `ConflictTake`: existing + `agent_id` nullable, `run_id: z.string()`, `finding_id: z.string().nullable()`.
- `Conflict`: existing (`file`, `line`, `title`, `takes`) + `group_id: z.string()`, `start_line`, `end_line`
  (int), `is_conflict: z.boolean()`.
- `MultiAgentRun`: existing + `pr_title: z.string().nullish()`.
- `RunEstimate = { agent_id: string, sample_size: int, avg_duration_ms: int|null, avg_cost_usd: number|null }`;
  `RunEstimatesResponse = { estimates: RunEstimate[] }`.
- `MultiAgentRunSummary = { id: string, ran_at: string, agent_count: int }`.

**Server layering (onion):**
- `server/src/db/schema/runs.ts` (infrastructure) — new column on `agentRuns`; `multiAgentRuns` must be
  declared before use in the `references(() => …)` callback (arrow fn is fine with later declaration).
- `server/src/modules/reviews/service.ts` (application) — validation of request form (throws
  `AppError('invalid_run_request', …, 400)`), agent resolution (`NotFoundError` → 404), orchestration.
- `server/src/modules/reviews/repository.ts` + `repository/run.repo.ts` (infrastructure) —
  `createMultiAgentRun`, `createAgentRun({…, multiAgentRunId?})`.
- `server/src/modules/reviews/run-executor.ts` (application) — concurrent fan-out.
- `server/src/modules/multi-agent/routes.ts` (presentation, thin) → `service.ts` (application:
  assembles DTO, totals, calls grouping) → `repository.ts` (infrastructure: Drizzle, `toDto` mappers;
  `$inferSelect` types never leave it) + `grouping.ts` (pure, no imports beyond contract types) +
  `constants.ts`.
- `server/src/modules/index.ts` — one import + one entry (`multiAgent`), appended last.

**Client (RSC boundary):**
- `client/src/app/repos/[repoId]/multi-agent/page.tsx` — `"use client"` page (needs search params,
  queries, SSE); reads `?run=<id>` (results) vs none (Configure); Configure pre-fill via
  `?pr=<prId>&agents=<id,id>`; drawer via `?trace=<runId>`.
- Colocated `_components/` (ConfigureRun, ResultsHeader, ColumnsView, AgentColumnCard, TabsView,
  DisagreementBlock, LearnEvalHooks), `helpers.ts` (pure: estimate formula, totals/format, status label),
  `constants.ts` (MAX_AGENTS=8, POLL_MS=5000, MIN_COL_PX=220, COLUMNS_SCROLL_AFTER=5).
- `client/src/lib/hooks/multiAgent.ts` — `useRunEstimates`, `useMultiAgentRun(id, { poll })`,
  `usePrMultiAgentRuns(prId)`; query keys `["multi-agent-run", id]`, `["pr-multi-agent-runs", prId]`,
  `["run-estimates"]`.
- `client/src/lib/hooks/reviews.ts` — `useRunReview` accepts `agentIds?: string[]`; on success also
  invalidates `["pr-multi-agent-runs", prId]`.
- Messages: new namespace `client/messages/en/multiAgent.json`; picker strings appended to
  `client/messages/en/prReview.json` under `runReview.*` (additive keys only).
- `client/src/vendor/ui/nav.ts` — append to WORKSPACE:
  `{ key: "multi-agent", label: "Multi-Agent Review", icon: "Users", href: "/repos/:repoId/multi-agent", gKey: "m" }`
  (`activeKeyFor` in `app-shell/helpers.ts` already maps `/multi-agent` → `"multi-agent"` — no edit).

## Phased tasks

### Phase 1 — Contracts, schema, migration, trigger + concurrent executor (sequential)

- **T1**
  - **Action:**
    1. **Contracts (both copies, identical except `.js` import extensions):** apply the shapes in
       *Architecture changes* to `contracts/observability.ts`, `contracts/platform.ts` (`RunRequest.agentIds`
       — keep it **permissive**: `z.array(z.string()).optional()`, no `.min/.max` — all form checks happen in
       the service so they return 400 `invalid_run_request`, not the global Zod 422), and
       `contracts/review-api.ts` (`multi_agent_run_id`). Update the observability header comment.
    2. **Schema:** in `server/src/db/schema/runs.ts` add to `agentRuns`
       `multiAgentRunId: uuid('multi_agent_run_id').references(() => multiAgentRuns.id, { onDelete: 'set null' })`
       (nullable) and an index on it (table-level index callback). Do not touch other columns (B may add CI
       columns after rebasing).
    3. **Migration:** `cd server && pnpm db:generate` → must create exactly `0012_*.sql`,
       `meta/0012_snapshot.json`, and one appended `_journal.json` entry. Inspect the SQL: it must contain
       only `ALTER TABLE "agent_runs" ADD COLUMN "multi_agent_run_id" uuid`, the FK constraint, and the
       index. If it contains anything else (e.g. drift from missing `0010` snapshot), stop and report —
       never hand-edit generated snapshot JSON. Do not rename the file.
    4. **Repository:** `run.repo.ts` → `createMultiAgentRun(db, { workspaceId, prId }): Promise<string>`;
       `createAgentRun` accepts optional `multiAgentRunId` (default null). Expose both through
       `ReviewRepository` facade.
    5. **Service:** `resolveTargets(workspaceId, { agentId?, all?, agentIds? })` — exactly one form; for
       `agentIds`: reject empty, >8, duplicates, or combined with `agentId`/`all` →
       `AppError('invalid_run_request', …, 400)`; resolve every id via `agentsRepo.getById` **before any
       insert**; any miss → `NotFoundError` (404). Return `{ targets, multi: boolean }` (or equivalent).
       `runReview(…, { multi })` — after the PR/repo lookups, if `multi` create the multi-agent run row,
       then the agent runs linked to it; return `multi_agent_run_id` (null otherwise). Keep fire-and-forget.
    6. **Routes:** `POST /pulls/:id/review` passes `agentIds` through and returns
       `{ pr_id, runs, reviews, multi_agent_run_id }`; rerun route returns `multi_agent_run_id: null`.
       Update the module doc comment. Rate limit config unchanged.
    7. **Executor:** replace the sequential `for (const { agent, runId } of jobs)` loop with
       `await Promise.allSettled(jobs.map(async ({ agent, runId }) => { …same body… }))`. Diff + intent
       stay loaded once before the fan-out; `failAll` unchanged.
  - **Module:** server (+ client contract mirror)
  - **Type:** backend
  - **Skills to use:** onion-architecture, drizzle-orm-patterns, postgresql-table-design, zod,
    fastify-best-practices, typescript-expert, security
  - **Owned paths:** `server/src/vendor/shared/contracts/observability.ts`,
    `server/src/vendor/shared/contracts/platform.ts`, `server/src/vendor/shared/contracts/review-api.ts`,
    `client/src/vendor/shared/contracts/observability.ts`, `client/src/vendor/shared/contracts/platform.ts`,
    `client/src/vendor/shared/contracts/review-api.ts`, `server/src/db/schema/runs.ts`,
    `server/src/db/migrations/0012_*.sql`, `server/src/db/migrations/meta/0012_snapshot.json`,
    `server/src/db/migrations/meta/_journal.json`, `server/src/modules/reviews/service.ts`,
    `server/src/modules/reviews/routes.ts`, `server/src/modules/reviews/run-executor.ts`,
    `server/src/modules/reviews/repository.ts`, `server/src/modules/reviews/repository/run.repo.ts`
  - **Depends-on:** none
  - **Risk:** medium (migration generation; concurrency)
  - **Known gotchas:**
    - The global error handler maps Zod errors to **422**; AC-19 needs **400 `invalid_run_request`** →
      validate forms in the service, keep `RunRequest` permissive (`server/src/app.ts` error handler).
    - Migrations never auto-run; `db:generate` needs no DB. Docker is unavailable here → do not run
      `db:migrate`/integration tests; report that they are pending.
    - `0010_skill_threat_level` has no snapshot file; drizzle diffs against `0011_snapshot.json` — verify
      the generated SQL is only the new column/FK/index.
    - `failAll` and `runOneAgent` already call `runBus.complete(runId)` per run; do not add a second
      completion. `markReviewed` running concurrently for several agents is idempotent — fine.
    - `@devdigest/reviewer-core` must not change (AC-25 = same pipeline per agent).
    - Contract copies: client copy has no `.js` extensions; no new files → no barrel edits.
    - Do not edit B's symbols (`contracts/eval-ci.ts`, CI fields) or `server/src/db/schema/ci.ts`.
  - **Acceptance:** (spec AC-18, AC-19, AC-20, AC-21, AC-22, AC-23, AC-24, AC-25, AC-56, AC-57; contract
    shapes for AC-26, AC-29)
    - `diff <(sed 's/\.js//g' server/src/vendor/shared/contracts/observability.ts) client/src/vendor/shared/contracts/observability.ts`
      prints nothing; same for `platform.ts` and `review-api.ts`.
    - `ls server/src/db/migrations/0012_*.sql` → exactly one file; `grep -c multi_agent_run_id` on it ≥ 1;
      the journal's last entry has `"idx": 12`.
    - `grep -n "Promise.allSettled" server/src/modules/reviews/run-executor.ts` → present; no
      `for (const { agent, runId } of jobs)` loop remains.
    - Code shows: form validation throws `invalid_run_request` with status 400 before any
      `createAgentRun`/`createMultiAgentRun`; unknown id → `NotFoundError` before inserts; legacy forms
      return `multi_agent_run_id: null`.
    - `cd server && pnpm typecheck` → only the 9 baseline errors in `run.repo.severity.test.ts`.
    - `cd server && env $(env | grep -o '^GIT_CONFIG_[A-Z_0-9]*' | sed 's/^/-u /') -u GIT_SSL_CAINFO pnpm exec vitest run --exclude '**/*.it.test.ts'`
      → 31 files / 268 tests pass (baseline), 0 failures.
    - `cd client && pnpm typecheck` → exit 0. `cd reviewer-core && npm run typecheck` → exit 0.

### Phase 2 — Read API ‖ client UI (run T2 and T3 concurrently)

- **T2**
  - **Action:** Create module `server/src/modules/multi-agent/`:
    - `constants.ts` — `LINE_WIDEN = 3`, `JACCARD_MIN = 0.3`, `NOTE_MAX = 140`, `ESTIMATE_WINDOW = 5`,
      `RECENT_LIMIT = 10`, `DELETED_AGENT_NAME = 'Deleted agent'`, severity rank map.
    - `grouping.ts` — pure `groupFindings(columns: AgentColumn[]): Conflict[]` and
      `computeTotals(columns): { agent_count, total_duration_ms, total_cost_usd }`. Rules: only findings
      of `status === 'done'` columns participate; pre-sort findings by (file, start_line, end_line, run_id,
      id) so output is order-independent; union-find on pairs with same `file` AND
      `[start-3, end+3]` ranges overlap AND (same `category` OR Jaccard(tokens(title)) ≥ 0.3), tokens =
      lowercase split on `/[^a-z0-9]+/`, empties dropped. Per group: `start_line`=min, `end_line`=max,
      `line`=start_line, `title` = title of the most severe member (tie: lowest start_line, then id),
      `group_id` = `${file}:${start}-${end}:${min member finding id}`; one take per done column in column
      order: most severe own finding (verdict = severity, `finding_id`, `note` = rationale truncated to
      140 chars) else `verdict: 'ignored'`, `finding_id: null`, `note: ''`; `persona` = agent name;
      `is_conflict` = any ignored OR >1 distinct flagged severity. Sort groups by file, start_line, title.
      Totals: count = columns.length; duration = max non-null duration (0 when none); cost = sum of
      non-null costs or null when all null.
    - `repository.ts` — workspace-scoped Drizzle reads: `getMultiRun(ws, id)` (row + PR number/title),
      `columnsFor(id)` (agent_runs where `multi_agent_run_id = id` ⟕ agents (name) ⟕ reviews by `run_id`
      for verdict/summary/score), `findingsForRuns(runIds)` (findings ⟗ reviews → `run_id`, `agent_id`),
      `listForPull(ws, prId, 10)` (with linked agent-run count, newest first), `estimates(ws)` (one query:
      `row_number() over (partition by agent_id order by ran_at desc)` over `agent_runs` with
      `status='done' AND source='local'`, keep rn ≤ 5, avg duration / avg non-null cost / count; left-join
      all workspace agents so agents without runs get `sample_size 0` + nulls). Map rows → contract DTOs
      inside the repository (snake_case), timestamps as ISO strings.
    - `service.ts` — `get(ws, id)` → 404 `NotFoundError` if missing/foreign; build columns (status map:
      `running|done|failed|cancelled`, anything else → `failed`; deleted agent → `agent_id: null`,
      `agent_name: 'Deleted agent'`), order columns by `agent_name.toLowerCase()` then `run_id`, attach
      findings, compute totals + groups. `listForPull(ws, prId)` → 404 if PR not in workspace.
      `estimates(ws)`. Pull dependencies from the `Container` (`container.db`); no LLM/GitHub/git access.
    - `routes.ts` — thin handlers with `IdParams` from `../_shared/schemas.js` and `getContext`:
      `GET /multi-agent-runs/:id`, `GET /pulls/:id/multi-agent-runs`, `GET /run-estimates`; declare
      response schemas with the contracts (`MultiAgentRun`, `z.array(MultiAgentRunSummary)`,
      `RunEstimatesResponse`).
    - `server/src/modules/index.ts` — append `import multiAgent from "./multi-agent/routes.js";` and the
      entry `multiAgent,` as the last item. Nothing else in that file.
  - **Module:** server
  - **Type:** backend
  - **Skills to use:** onion-architecture, fastify-best-practices, drizzle-orm-patterns, zod,
    typescript-expert, security
  - **Owned paths:** `server/src/modules/multi-agent/routes.ts`, `server/src/modules/multi-agent/service.ts`,
    `server/src/modules/multi-agent/repository.ts`, `server/src/modules/multi-agent/grouping.ts`,
    `server/src/modules/multi-agent/constants.ts`, `server/src/modules/index.ts`
  - **Depends-on:** T1
  - **Risk:** medium (grouping determinism; estimate SQL)
  - **Known gotchas:**
    - Workspace scoping: `multi_agent_runs.workspace_id` must equal the caller's workspace, else 404
      (AC-30) — never return foreign rows; same for the PR on the list route.
    - Findings link to runs only through `reviews.run_id` (`findings.review_id → reviews`); a run with no
      review (failed/running) has zero findings — that is correct.
    - Estimates must exclude `source='ci'` and non-`done` runs (AC-54) and must not touch
      `container.llm`/`container.github`/`container.git` (AC-55).
    - Read-only module: never write rows, never touch `reviews/` files (owned by T1).
    - `$inferSelect` types stay inside `repository.ts`; service/routes use contract types.
    - `server/src/modules/index.ts` is shared with worktree B: append-only, no reordering.
  - **Acceptance:** (spec AC-26, AC-27, AC-28, AC-29, AC-30, AC-31, AC-32, AC-33, AC-34, AC-35, AC-36,
    AC-37, AC-54, AC-55; supports AC-16)
    - `git diff server/src/modules/index.ts` shows exactly +2 lines (one import, one entry), 0 deletions.
    - `grep -nE "container\.(llm|github|git)" server/src/modules/multi-agent/` → no matches.
    - `grep -nE "from ['\"](drizzle-orm|fastify)" server/src/modules/multi-agent/grouping.ts` → no matches
      (pure module).
    - Code shows each grouping rule above (±3 widening, category OR Jaccard ≥ 0.3, transitive union-find,
      done-only takes, 140-char note, conflict rule, sort order) and the totals rule.
    - `cd server && pnpm typecheck` → only the 9 baseline errors.
    - Server unit suite (command in T1) → 0 failures; `test/routes-smoke.test.ts` still passes (module
      registers cleanly).

- **T3**
  - **Action:**
    1. **Hooks:** new `client/src/lib/hooks/multiAgent.ts` (`useRunEstimates`, `useMultiAgentRun(id,
       { poll })` with `refetchInterval: poll ? 5000 : false`, `usePrMultiAgentRuns(prId)`) using the API
       table paths and contract types. In `client/src/lib/hooks/reviews.ts` extend `RunReviewInput` /
       `useRunReview` with `agentIds?: string[]` (send `{ agentIds }` when present) and invalidate
       `["pr-multi-agent-runs", prId]` on success. Do not change other hooks.
    2. **PR-page picker** (`RunReviewDropdown`): keep the export name, props, and the trigger button
       label "Run Review"/"Running…". Replace the click-to-run `Dropdown` menu with a toggleable popover
       panel (`AgentPickerPanel.tsx`, rendered **only when open**) containing: optional merged warning,
       heading "Pick agents to run", one `Checkbox` row per agent (enabled preselected, disabled with
       "disabled" hint, still selectable), per-agent "~Ns" or "no history" from `useRunEstimates`, cap at 8
       with an explanation, run button with the AC-3/AC-4 labels, disabled while `run.isPending`, and
       "Configure agents…" → `/agents`; empty agents → existing "No agents yet — create one". Confirm →
       single `run.mutateAsync({ prId, agentIds })`, then `onRunsStarted(runIds)` exactly as today. When
       the response has `multi_agent_run_id` and ≥2 agents were selected, render a "Compare in Multi-Agent
       Review" link next to the trigger → `/repos/${repoId}/multi-agent?run=${id}` (stay on the PR page).
       Add an optional `repoId` prop (link only renders when present); thread it from
       `pulls/[number]/page.tsx` → `PrDetailHeader` → `RunReviewDropdown` (prop pass-through only).
       Keyboard: Space toggles checkboxes, Escape closes the panel, visible focus.
    3. **Multi-Agent Review page** `client/src/app/repos/[repoId]/multi-agent/page.tsx` inside `AppShell`:
       - **Configure** (no `?run`): PR selector (`usePulls(repoId)`, status open only); "Pick a pull
         request first" empty state + disabled run; agent checkbox cards (name, description, model,
         "duration · cost" or "no history"), Select all / Clear all, max 8; estimate line via pure helper
         `estimateTotals(selected, estimates)` → `{ seconds: max avg, cost: sum avg, withoutHistory } | null`
         rendering "≈ {T}s · ${C} · parallel fan-out" (+ "· N without history"; "No estimate yet");
         run button "Run multi-agent review (N)" / "Run 1 agent" → `useRunReview({ prId, agentIds })` →
         `router.push(?run=<multi_agent_run_id>)`; recent runs list (`usePrMultiAgentRuns`, ≤10, time +
         agent count, links); pre-fill from `?pr=&agents=`; no agents → empty state linking to `/agents`.
       - **Results** (`?run=<id>`): `useMultiAgentRun(id, { poll: anyColumnRunning })`; 404 → ErrorState.
         Header: PR #number + title, "N agents · parallel · {s}s · ${c}", Columns/Tabs switch (default
         Columns, exposes pressed state via `aria-pressed`/tablist), "Configure run" →
         `?pr=<pr_id>&agents=<column agent ids>`.
       - **Columns**: one `AgentColumnCard` per column — header name, text status label (Queued /
         Running {elapsed}s / Done / Failed / Cancelled), duration + cost when known, score when done;
         running columns call `useRunEvents([run_id])` and invalidate `["multi-agent-run", id]` when its
         `running` flips false; body = findings (SeverityChip, title, file:line) or failure reason; footer
         "View trace" + findings count. Container: CSS grid; when columns > 5 use horizontal scroll with
         `minmax(220px, 1fr)` columns.
       - **Tabs**: one tab per column (name + score); selected → summary card (score, summary, duration ·
         cost, "View trace") + each finding rendered with the existing PR-page `FindingCard` (imported in
         place; `onAction` → `useFindingAction` with the run's `pr_id`, then invalidate the multi-run query)
         followed by a small `LearnEvalHooks` row: two **disabled** buttons "Learn" / "Turn into eval case"
         with a `title` tooltip explaining they arrive with Memory / Evals.
       - **"Where agents disagree"** (below both modes): fewer than 2 done columns → "Needs at least two
         completed agents to compare"; else list groups (file:line, title, one cell per take: agent name,
         severity or "did not flag", note); "Show only conflicts" `Toggle` default off (exposes state); empty
         → "No findings to compare" / "No conflicts".
       - **View trace**: set `?trace=<run_id>` and mount the existing `RunTraceDrawer` (imported in place
         from the PR-page folder) with `runId`, `agentName`, `prNumber`, `running={column.status==='running'}`,
         and `findings` from the column.
       - All LLM/PR text rendered as plain JSX text (no `dangerouslySetInnerHTML`, never in URLs except ids).
    4. **i18n:** every new string from `client/messages/en/multiAgent.json` (new namespace) or new keys
       under `runReview.*` in `client/messages/en/prReview.json` (append only; keep existing keys).
    5. **Nav:** append the `multi-agent` item (see Architecture changes) to the WORKSPACE group in
       `client/src/vendor/ui/nav.ts`. No other edit in that file.
  - **Module:** client
  - **Type:** ui
  - **Skills to use:** frontend-architecture, next-best-practices, react-best-practices, typescript-expert,
    security
  - **Owned paths:** `client/src/lib/hooks/multiAgent.ts`, `client/src/lib/hooks/reviews.ts`,
    `client/src/app/repos/[repoId]/multi-agent/**`,
    `client/src/app/repos/[repoId]/pulls/[number]/_components/RunReviewDropdown/RunReviewDropdown.tsx`,
    `client/src/app/repos/[repoId]/pulls/[number]/_components/RunReviewDropdown/AgentPickerPanel.tsx`,
    `client/src/app/repos/[repoId]/pulls/[number]/_components/RunReviewDropdown/constants.ts`,
    `client/src/app/repos/[repoId]/pulls/[number]/_components/RunReviewDropdown/styles.ts`,
    `client/src/app/repos/[repoId]/pulls/[number]/_components/PrDetailHeader/PrDetailHeader.tsx`,
    `client/src/app/repos/[repoId]/pulls/[number]/page.tsx`, `client/messages/en/multiAgent.json`,
    `client/messages/en/prReview.json`, `client/src/vendor/ui/nav.ts`
  - **Depends-on:** T1
  - **Risk:** medium-high (largest task; picker must keep the existing smoke test green)
  - **Known gotchas:**
    - `RunReviewDropdown.test.tsx` mocks only `useAgents`, `useRunReview`, `useRouter` and asserts the text
      "Run Review". Do **not** call `useRunEstimates`, `useParams`, or any other hook at the dropdown's top
      level — only inside the panel that renders when open. Do not edit the test file.
    - `useRunEvents` closes on terminal events or unmount; `running` flips false only when all its streams
      close → subscribe **per column** (`[run_id]`), not one hook for all columns. It also toasts `error`
      events (existing behaviour) — acceptable.
    - `useFindingAction` only invalidates `["reviews", prId]`; also invalidate `["multi-agent-run", id]`.
    - The drawer and `FindingCard` are owned by the PR page: import, never edit or copy them (AC-48).
    - `activeKeyFor` already returns `"multi-agent"` for `/multi-agent` paths → nav `key` must be exactly
      `"multi-agent"`. Worktree B uses a different shortcut letter; `m` is A's.
    - next-intl: missing keys render as the key string — add every key to the JSON; new namespace files are
      auto-loaded by `src/i18n/request.ts` (no registry edit).
    - `client/insights/gotchas.md` says `@devdigest/shared` resolves to the server copy — that is stale;
      the client `tsconfig.json` points at `client/src/vendor/shared` (T1 already mirrored contracts).
    - Do not touch B's areas (CI Runs page, agent CI tab, `ci/`, `agent-runner/`).
  - **Acceptance:** (spec AC-1..AC-17, AC-38..AC-53; client half of AC-46/AC-48/AC-49)
    - `git diff client/src/vendor/ui/nav.ts` → one added object in WORKSPACE with `key: "multi-agent"`,
      `gKey: "m"`, 0 deleted lines.
    - `git diff client/messages/en/prReview.json` → additions only.
    - `grep -rn "RunTraceDrawer" client/src/app/repos/[repoId]/multi-agent` → imports from the
      `pulls/[number]/_components/RunTraceDrawer` path; `find client/src -name "RunTraceDrawer.tsx" | wc -l`
      → 1.
    - `grep -rn "dangerouslySetInnerHTML" client/src/app/repos/[repoId]/multi-agent` → no matches.
    - Code shows the label rules (AC-3/4), single request with `agentIds` (AC-5/15), compare link (AC-6),
      estimate helper max/sum/"without history"/"No estimate yet" (AC-13/14), 5 s polling + per-column SSE
      refetch (AC-41/42), >5 columns horizontal scroll with 220 px min (AC-44), disabled Learn/Eval with
      tooltip (AC-47), conflict toggle default off + empty/needs-two messages (AC-51..53).
    - `cd client && pnpm typecheck` → exit 0.
    - `cd client && pnpm test` → 15 files / 59 tests pass (baseline), incl. `RunReviewDropdown.test.tsx`
      and `RunTraceDrawer.test.tsx`.

## Testing strategy

No new tests in this run (user constraint). Verification = existing suites + typecheck + code evidence.

- Server unit (hermetic), cloud-safe:
  `cd server && env $(env | grep -o '^GIT_CONFIG_[A-Z_0-9]*' | sed 's/^/-u /') -u GIT_SSL_CAINFO pnpm exec vitest run --exclude '**/*.it.test.ts'`
  — baseline 31 files / 268 tests green.
- Server typecheck: `cd server && pnpm typecheck` — baseline = 9 pre-existing errors in
  `run.repo.severity.test.ts`; pass = no new errors.
- Client: `cd client && pnpm typecheck` (baseline clean) and `cd client && pnpm test` (baseline 15 / 59).
- reviewer-core: `cd reviewer-core && npm run typecheck` — must stay green (unchanged).
- Integration (`cd server && pnpm exec vitest run .it.test`) and `pnpm db:migrate`: **require Docker —
  not available in this cloud run**; run locally before merge per the spec's verification list.
- Gate guidance for `plan-verifier`: for ACs whose spec "observable" names a test, verify the behaviour by
  code evidence (`file:line`) and mark `done` when satisfied; record "test pending" in notes — do **not**
  mark `missing` solely because a test does not exist (otherwise the fix loop would try to make
  implementers write tests, which this workflow forbids).

## Post-implementation gate & fix loop

Recommended agents after T1–T3 (cheap but covering the base functionality):

1. **In parallel, both on Sonnet, read-only:**
   - `architecture-reviewer` — scoped to the changed-file set only
     (`git diff --name-only` + untracked files in this worktree), not the whole repo. Focus: onion layering
     in `multi-agent/` and `reviews/`, DI via container, no `process.env`, thin routes, pure `grouping.ts`,
     RSC/`"use client"` boundaries, no forked drawer. (If token budget is tight, `architecture-reviewer-lite`
     is the cheaper drop-in.)
   - `plan-verifier` — inputs: this plan + the spec's AC list; produces the AC-1..AC-57 traceability matrix.
2. **Fix backlog** = architecture findings with severity critical/high + plan-verifier rows `missing` /
   `partial` (medium/low → report only).
3. **Fix loop: max 2 iterations, max 2 fix implementers per iteration** — at most one for server files
   and one for client files (disjoint owned paths, so they may run concurrently). Re-review only the touched
   files / only the previously failing AC rows. Stop on empty backlog, no progress, or after iteration 2,
   then hand remaining findings to the human.
4. Then (outside this run) `pr-self-review` before push; never push/merge from run-plan.

If emulated in the cloud: spawn general-purpose agents instructed to follow
`.claude/agents/implementer.md`, `.claude/agents/architecture-reviewer.md`, `.claude/agents/plan-verifier.md`.

## Risks & mitigations

- **T3 is large** (picker + full page) → mitigated by colocated small components and pure helpers. If the
  T3 implementer reports blocked/over-budget, the orchestrator may split the remainder into **T3b** (page
  results modes) with disjoint paths — 4th implementer, still within the user's emergency cap of 5.
- **Concurrency increases provider rate-limit pressure** → accepted by the spec (isolated failures, AC-23).
- **Migration drift** (missing 0010 snapshot) → T1 inspects generated SQL and stops instead of
  hand-editing.
- **Merge with worktree B** → A merges first; B regenerates its migration after rebasing; shared files
  touched only with one-line appends (`modules/index.ts`, `nav.ts`); contract edits limited to A's symbols.
- **Existing smoke tests break due to new hooks** → gotcha recorded in T3; picker data hooks only inside
  the open panel.
- **No integration tests runnable here** → AC-18/20/26/31/54 integration observables are verified by
  code in the gate and must be exercised locally (Docker) before merge.
- **Contract widening (`agent_id` nullable)** → no current consumers; flagged under Open questions.

## Red-flags check

- [x] Every requirement maps to a task (R1/R2/R6 → T3; R3/R8 → T1; R4/R5/R7 → T2; R2 list/estimates → T2;
      R9/R10 → all)
- [x] No specification was authored or edited — requirements were taken as input
- [x] Execution mode is recorded and the plan is shaped for it (3 implementers, peak concurrency 2)
- [x] Dependencies form a DAG (T1 → T2, T1 → T3; no cycles)
- [x] (multi-agent) Concurrent tasks have non-overlapping Owned paths (T2 server/multi-agent + index.ts ‖
      T3 client paths only)
- [x] Every Acceptance is measurable (commands with expected output, grep checks, code-evidence items)
- [x] Edits to existing shared contracts are explicitly called out (observability.ts, platform.ts,
      review-api.ts; both copies; no consumers broken)
