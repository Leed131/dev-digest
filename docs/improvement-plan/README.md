# Whole-project improvement plan (L02)

- **Date:** 2026-11-28
- **Method:** three parallel read-only reviews (server, client, reviewer-core + e2e).
  Each review was run against the project skills and its findings were
  verified in code.
- **Skills used:**
  - `server-onion-architecture`, `fastify-best-practices`, `drizzle-orm-patterns`
  - `client-ui-architecture`, `react-best-practices`, `next-best-practices`,
    `react-testing-library`
  - `typescript-expert`
- **Finding format:** `[SEVERITY] path:line — rule (skill) — fix — effort`.

## Phase 1: correctness and security (do now, effort S each)

| # | Sev | Where | Problem | Fix |
|---|---|---|---|---|
| 1 | CRITICAL | `reviewer-core/src/grounding.ts:41` | A finding with lines 1–1e9 passes the grounding gate for any changed file, and the line-by-line loop can hang the process | Reject `start < 1` and oversized ranges; check intersection against sorted line numbers |
| 2 | CRITICAL | `reviewer-core/src/prompt.ts:102` + `server/.../reviews/helpers.ts` `taskLine` | The PR title and author (author-controlled text) reach the prompt without `wrapUntrusted()` | Pass the title and author as an untrusted part; the task line stays trusted |
| 3 | WARNING | `reviewer-core/src/prompt.ts:31` | Only the exact `</untrusted>` is escaped; `</UNTRUSTED >` closes the block | Escape with a case- and space-insensitive regex |
| 4 | WARNING | `reviewer-core/src/review/run.ts:208` | The verdict comes from the model before grounding, so it can say `request_changes` with 0 findings | Derive it from the grounded findings |
| 5 | WARNING | `reviewer-core/src/review/reduce.ts:283` | `sliceDiff` matches `b/foo.ts.bak` for `foo.ts`, and its fallback returns an empty diff | Match the header exactly; build the fallback from the hunks |
| 6 | CRITICAL | `server/.../repo-intel/routes.ts:38,53` | `index-state` and `resync` ignore the workspace (cross-tenant) | Check the repo belongs to the workspace first |
| 7 | CRITICAL | `server/.../reviews/routes.ts:113-124`, `run.repo.ts:94,219` | `/runs/:id/cancel`, `/trace` and `/events` are not workspace-scoped | Filter by `agent_runs.workspace_id` |
| 8 | WARNING | `server/.../reviews/repository/review.repo.ts:97-117` | `getFinding` and `findingContext` are unscoped in the repository | Scope the query |
| 9 | WARNING | `server/.../reviews/repository/run.repo.ts:78-91` | `deleteAgentRun` runs two deletes without a transaction | `db.transaction` |
| 10 | WARNING | `client/.../AgentEditor/_components/ConfigTab/ConfigTab.tsx:18-39` | Server state is copied into 9 `useState` values with an effect reset | `key={agent.id}`, no effect |
| 11 | SUGGESTION | `client/src/components/mermaid-diagram`, `lib/types.ts PrRowView` | Dead code | Delete |

## Phase 2: layering and thin pages (next, effort M–L)

| # | Sev | Where | Fix |
|---|---|---|---|
| 12 | CRITICAL | `server/.../pulls/routes.ts` (360 lines, GitHub + Drizzle + aggregation in the route) | `pulls/repository.ts` + `pulls/service.ts`; each handler makes one service call |
| 13 | CRITICAL | `server/.../pulls/routes.ts:218-252` | Replacing PR files, commits and the row in one `db.transaction` |
| 14 | CRITICAL | `server/.../polling/routes.ts` | Duplicates the PR upsert, which has already drifted; reuse `PullsService.syncFromGitHub` |
| 15 | CRITICAL | `server/.../settings/routes.ts` | Secrets, LLM and GitHub calls and Drizzle in the route; move to `settings/service.ts` + `repository.ts` |
| 16 | WARNING | `server/.../reviews/run-executor.ts:223-239` | `persistReviewOutcome` in one transaction |
| 17 | WARNING | `server/.../workspace/routes.ts`, `settings/feature-models.ts` | Drizzle outside repositories |
| 18 | CRITICAL | `client/.../pulls/[number]/page.tsx` (185 lines) | `PrDetailView`; cache invalidation into hooks |
| 19 | CRITICAL | `client/.../agents/[id]/page.tsx` | `AgentEditorView` + `styles.ts` + i18n keys |
| 20 | WARNING | `client/.../pulls/page.tsx` | `PullsView` + `filterPulls` helper; sort in the URL |
| 21 | WARNING | Hard-coded strings in `PrDetailHeader`, `FindingsTab`, `DiffTab`, `AddRepoView`, `app/page.tsx` | next-intl keys |
| 22 | WARNING | No tests for `ConfigTab`, `DiffTab`, `FindingsSummary`, `diff-viewer`, `SeverityCounters`, `AddRepoView` | Colocated RTL tests |
| 23 | WARNING | `client/src/lib/hooks/reviews.ts:99` | Use the shared `PrCommentInput`; add an `ActiveRun` contract |

## Phase 3: structure (later, effort M)

| # | Where | Fix |
|---|---|---|
| 24 | `reviewer-core/tsconfig.json` | `@devdigest/shared` resolves into `server/`; move the contracts into a top-level `shared/` package |
| 25 | `reviewer-core/src/llm/openrouter.ts` | Network adapter inside the "pure" core; move it to an adapters entry point |
| 26 | `server/src/adapters/astgrep`, `repo-intel/service.ts` (765 lines) | Adapter imports module constants; add a `CodeParser` port and split the service |
| 27 | client pages | Server-component pages + `loading.tsx`/`error.tsx` (next-best-practices) |
| 28 | `client/src/components/diff-viewer` | Used by one route; colocate it, and use `@/` imports instead of `../../../../` |
| 29 | `e2e/specs/02,04,05,07` | Wait on roles or test ids, and navigate by seeded id |

## Already good

- `skills`, `agents` and `repos` routes are thin; services type against ports.
- No `fetch` outside `client/src/lib/api.ts`; `_components` nesting is ≤ 2.
- reviewer-core is strict TypeScript with no `any`. Scoring, grounding and
  prompt assembly live in one place, and the server re-uses them.

## Execution

- **Phase 1: done (items 1–11).** Three agents ran in parallel, one per
  module (reviewer-core, server, client), each in its own git worktree. Their
  commits were cherry-picked into one branch, and every gate was then re-run
  on the combined result:

  | Module | Typecheck | Tests |
  |---|---|---|
  | reviewer-core | ✓ | 71/71 |
  | server | ✓ | unit 203/205 (the 2 known `git-adapter-safety` sandbox failures); integration 43/43, including the new `workspace-isolation.it.test.ts` |
  | client | ✓ | 115/115 |

  Notes:
  - Item 8 had no live leak: the old code already returned 404 via an
    in-memory check. The scoping now lives in the query.
  - Item 10 kept the existing save behaviour (full patch, no dirty
    detection).
  - `mermaid` stays in `client/package.json` (unused now). Removing it needs
    a lockfile change, so ask first.
- **Phase 2: done (items 12–23).** Two agents ran in parallel, one for the
  server and one for the client, each in its own worktree. Their commits were
  cherry-picked onto `main` after #22.

  Results:
  - Route files shrank: `pulls` 360 → 53 lines, `settings` → 51, `polling` → 22,
    `workspace` → 20.
  - The three thick `page.tsx` files are now 11 lines each.

  Gates on the combined result:

  | Module | Typecheck | Tests |
  |---|---|---|
  | server | ✓ | unit 214/216 (the 2 known sandbox failures); integration 46/46 |
  | client | ✓ | 133/133 |
  | reviewer-core | ✓ | 71/71 |

  A Playwright smoke run against the live app loaded the PR list (including
  `?sort=`), PR detail, the agent editor Skills and Config tabs, the Skills
  page and onboarding with 0 page errors.

  Left for later:
  - the hard-coded "% conf" in FindingsSummary
  - a shared `ActiveRun` contract
  - removing the unused `mermaid` dependency (needs a lockfile change)
- **Phase 3** is a separate PR. Each must keep all typecheck and
  unit and integration tests green.
