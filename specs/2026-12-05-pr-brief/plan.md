# Implementation plan: PR Brief (Overview)

- **Spec:** `specs/2026-12-05-pr-brief/spec.md`
- **Author:** implementation-planner (opus; run as `general-purpose` + "follow `.claude/agents/implementation-planner.md`", the type is not registered in this cloud session) · 2026-12-05
- **Status:** Approved — cross-model review applied; Q6–Q8 defaults accepted by the user ("defaults", 2026-12-05)
- **Gate note:** the spec was Draft (Q6–Q8 open) when planned; the caller asked to plan with the suggested defaults. Tasks that depend on an open answer are marked **[Q6]**, **[Q7]**, **[Q8]**.

## Requirement check

| AC-ID | Issue | Question / recommendation | Suggested answer |
|---|---|---|---|
| AC-39 [Q6] | Open marker | Cost chip in the brief card shows the brief's own generation cost/tokens? | Yes — `PrBriefRecord.cost_usd/tokens_in/tokens_out`; unknown cost shows "—". |
| AC-40 [Q8] | Open marker | Follow existing errors? | Yes — `NotFoundError` (404), `ValidationError` (422, `server/src/platform/errors.ts:25`) with `details.reason='no_changed_files'`. |
| AC-41 [Q8] | Open marker | Regenerate allowed on a merged PR? | Yes; no status check is added. |
| History [Q7] | Out of scope | `PrBrief.history` is required today. | Make it optional; the existing Prior PRs accordion (L04) stays as is. |
| AC-30, 37, 38 [Q8] | Defaults to confirm | Caps 8/6; keys in `brief.json`; keyboard access. | Accept. |
| AC-14 | Not fully feasible as worded | `maxRetries: 0` disables the schema re-prompt, but the adapter still wraps the attempt in `withRetry` for 429/5xx/network errors (`server/src/adapters/llm/openai.ts:97`, `server/src/platform/resilience.ts:46`). | Accept the onboarding precedent and log `attempts=`; a new port option would touch every adapter. |
| AC-16 | Measurement | Input counted with `container.tokenizer.count` (tiktoken, `server/src/platform/container.ts:166`); the provider count may differ slightly. Output capped with `maxTokens: 1500`; truncated output fails validation → AC-19 path. | Accept. |
| AC-17 | Gap | Still over budget after the four trims? Blast summary/symbols are "never trim". | Hard-cap the changed-symbol list as the final step so the budget always holds. |
| AC-10/11 | Unclear | "Inside a changed hunk" / "near"? | Exact = the line exists on the right side of the patch (`add` or `ctx`); else nearest `add`/`ctx` within 20 lines; else file top. |
| AC-7 | Definition | What is the "blast map"? | `changed_symbols[].file` ∪ every `downstream[].callers[].file`. |
| AC-26 | Definition | Which runs are "latest", do skill docs count? | Latest `done` run per agent on the PR; agent `contextDocs` + context docs of its prompt skills, as `reviews/run-executor.ts:204-215` does. |
| AC-31 | Design overlap | Design shows review prose inside the banner. | Pass the review's own `summary` to `VerdictBanner` (as `ReviewRunAccordion.tsx:154`); the brief summary goes below it under its own label. |
| AC-4 | Clarify | Intent/Blast from live cards or snapshots? | Keep the live `IntentCard`/`BlastRadiusCard`; snapshots are stored for the prompt and provenance only. |
| AC-29 | Testable part | "Ignores injected instructions" is not unit-testable. | Test the fencing (`wrapUntrusted`) + the system-prompt rule. |

## Approach

New server module `brief`, copying the onboarding pattern: gather inputs with no model call (PR row, stored intent — never detected, blast, smart-diff stats, project-context docs); pure helpers assemble a fenced prompt ≤ 8,000 tokens with no hunk bodies, trimming in a fixed order; exactly one `completeStructured` call (`risk_brief` model, `maxRetries: 0`, timeout, `maxTokens: 1500`); validate, drop refs not in PR files ∪ blast map, upsert `pr_brief.json`; on failure store nothing; coalesce in-flight requests; one log line per generation.

Client: `PrBriefBlock` replaces `PrBriefCard`. Focus/risk clicks route to `?tab=diff&file=&line=`; the shared diff viewer gains a generic `focus` prop that opens the file and scrolls to the line.

## AC coverage

| AC-ID | Tasks | Tests |
|---|---|---|
| AC-1, AC-2, AC-36 | T8 | `OverviewTab.test.tsx`, `PrBriefBlock.test.tsx` |
| AC-3, AC-4 | T4, T8 | `brief-service.test.ts`, `PrBriefBlock.test.tsx` |
| AC-5, AC-6, AC-20 | T1, T2 | `brief-contract.test.ts`, `brief-helpers.test.ts` |
| AC-7, AC-8, AC-30 | T2 | `brief-helpers.test.ts` |
| AC-9, AC-34 | T7, T9 | `BriefRiskAreas.test.tsx`, `BriefReviewFocus.test.tsx` |
| AC-10, AC-11 | T7 | `diff-viewer/helpers.test.ts`, `DiffTab.test.tsx` |
| AC-12 | T4, T5, T6 | `brief.it.test.ts`, `PrBriefBlock.test.tsx` |
| AC-13 | T4, T8 | service test (`intent.detect` 0 calls), block test (no POST `/intent`) |
| AC-14, AC-15, AC-21, AC-25 | T4 | `brief-service.test.ts` |
| AC-16, AC-17, AC-18, AC-29 | T2 | `brief-helpers.test.ts` |
| AC-19 | T4, T6, T8 | service test, `PrBriefBlock.test.tsx` |
| AC-22, AC-23 | T3, T4 | `brief.it.test.ts` |
| AC-24 | T8 | `PrBriefBlock.test.tsx` |
| AC-26, AC-27, AC-28 | T2, T3, T4 | helpers, service, it tests |
| AC-31, AC-32 | T8 | `PrBriefBlock.test.tsx` |
| AC-33, AC-35, AC-38, AC-42 | T9 | risk / focus tests |
| AC-37 | T6 | every `t()` key exists in `brief.json` |
| AC-39 [Q6] | T8 | `PrBriefBlock.test.tsx` |
| AC-40 [Q8], AC-41 [Q8] | T4, T5 | `brief.it.test.ts` |

## Context & evidence

- Contract lacks `summary`/`review_focus`; intent/blast/history required: `server/src/vendor/shared/contracts/brief.ts:135-140`; client copy identical; only a type re-export at `client/src/lib/types.ts:35`.
- `pr_brief` (`pr_id` pk, `json`, no workspace column): `server/src/db/schema/reviews.ts:71-76`.
- Precedent for the call, coalescing, deadline, log line: `server/src/modules/onboarding/service.ts`; routes `onboarding/routes.ts`; registry `server/src/modules/index.ts`.
- Container getters exist for `intent`, `projectContext` (`server/src/platform/container.ts:124-132`); none for blast / smart-diff.
- `BlastService.get(ws, prId, log)` refreshes `pr_files` via `container.pulls.getDetail` (`blast/service.ts:26-47`); `SmartDiffService.get` (`smart-diff/service.ts:14`); `resolveForRun({repo, baseBranch, agentPaths, skills, log})` (`project-context/service.ts:163`); `resolveFeatureModel` (`settings/feature-models.ts:47`); LLM port options (`vendor/shared/adapters.ts:55-80`); `wrapUntrusted` (`server/src/platform/prompt.ts:8`).
- Client: brief rendered at `OverviewTab.tsx:36`; Run Review already in `PrDetailHeader.tsx:87` (AC-1 holds after replacement); `?tab` at `PrDetailView.tsx:60`; FileCard open state `manualOpen ?? autoOpen` (`components/diff-viewer/FileCard/FileCard.tsx:56`); blockers rule `ReviewRunAccordion.tsx:63`; `githubBlobUrl` (`client/src/lib/github-urls.ts:24`).
- **Applicable INSIGHTS** — server: tables without a workspace column are scoped through a `pull_requests` join, one row per PR, stale computed in the DTO (pr_intent, 2026-11-29); `completeStructured` needs `maxRetries: 0`; register the in-flight promise before the first `await`; Zod errors → 422; `.it` tests skip silently without Docker. Client: edit both vendored copies; new messages namespace needs no registration; `formatUsd` never prints `$0.00`; `IconBtn` needs `label`; scroll in `requestAnimationFrame` (child effects run first); expand files before hovering diff lines in tests; mock `next/navigation`.

## Modules touched

| Module | Why | Checks |
|---|---|---|
| server | contract, `brief` module, prompt, container getters | `pnpm typecheck`, unit lane, `brief.it` with Docker |
| client | contract, hooks, Overview block, diff focus, messages | `pnpm typecheck`, `pnpm test` |

reviewer-core, e2e and mcp are not touched.

## Design

- **Contract (both `brief.ts` copies):** `BriefFileRef {file, start_line?, end_line?}`; `Risk.file_refs: BriefFileRef[]` (`kind` stays as icon hint); `ReviewFocusItem {file, line, reason}`; `BriefMissing {item: 'intent'|'blast'|'specs', reason}`; `PrBrief {summary, risks (max 8), review_focus (max 6), intent: Intent|null, blast: BlastRadius|null, history?: PrHistory, missing: BriefMissing[]}`; `PrBriefStored = PrBrief & {version, head_sha, generated_at, model, provider, tokens_in, tokens_out, cost_usd|null}`; `PrBriefRecord = PrBriefStored & {pr_id, stale}`.
- **Data:** no migration; a stored row that fails to parse is treated as "no brief".
- **API:** `GET /pulls/:id/brief` → `PrBriefRecord | null`, never calls the LLM. `POST /pulls/:id/brief` → `PrBriefRecord` (rate limit 10/min). Errors: 404 unknown PR / other workspace; 422 `no_changed_files`; 502 `ExternalServiceError {reason: llm_timeout|llm_invalid_output|llm_error, model}`.
- **Service flow** (`generate`, coalesced on `${ws}:${prId}`): (1) read PR and `head_sha` at start; (2) files via `container.smartDiff.get`, fallback `container.pulls.getDetail`, none → 422; (3) `container.intent.get`, null → `missing intent:not_detected`; (4) `container.blast.get`, degraded/throws → `missing blast:<reason>`; (5) agent ids from latest done runs, else enabled agents → docs + skill docs → `resolveForRun`, none → `missing specs:none_attached`; (6) `assembleBriefInput`; (7) one call; (8) `groundBrief`; (9) upsert; (10) log `pr_brief.generate pr=<id> status=ok|failed llm_calls=1 attempts=<n> tokens_in tokens_out cost_usd=<n|unknown> input_tokens=<n> trimmed=<list> dropped_refs=<n>`.
- **Prompt:** `server/src/prompts/brief.system.md` (output rules, caps, English, untrusted-data rule). User message: fenced blocks `pr-description`, `intent`, `specs`, `callers`; file stats and blast summary as plain lists; never hunk bodies.
- **UI:** `OverviewTab` renders `PrBriefBlock` with states empty (Generate), skeleton, error + retry (previous brief stays), stale notice + Regenerate, missing list. Banner = `VerdictBanner` from `reviews[0]`, hidden without a review; then summary + cost chip [Q6]. As in the design: Risk areas in the left column under Intent, Review focus full width below. Click → `onOpenFile(path, line?)` → `PrDetailView` sets `?tab=diff&file=&line=` → `DiffTab` passes `focus` to `DiffViewer`/`SmartDiffGroup` → `FileCard` opens and scrolls to `data-new-line`.

## Tasks (in order, one commit each)

| # | Task | Files | Skill(s) | Covers | Group | Done when |
|---|---|---|---|---|---|---|
| T1 | Contract changes above in both copies + index exports; history optional [Q7] | `{server,client}/src/vendor/shared/contracts/brief.ts`, both `index.ts` | zod | AC-20, AC-5, AC-6, infra→AC-22 | A | both typechecks; `diff` of the copies empty; `brief-contract.test.ts` |
| T2 | Pure helpers + constants: `normalizePath`, `groundBrief` (drop refs, drop empty risks, caps [Q8]), `assembleBriefInput` (budget 8,000; trim specs → callers → description/issue+intent → file stats → symbol hard cap), fencing, `buildMissing`, `toRecord` (stale), LLM output schema, prompt file | `server/src/modules/brief/{helpers,constants,llm-schema}.ts`, `server/src/prompts/brief.system.md` | server-onion-architecture, zod | AC-7, 8, 16, 17, 18, 27, 28, 29, 30 | B | typecheck; `brief-helpers.test.ts` |
| T3 | `BriefRepository`: `getPull`, `getJson`/`upsert` scoped through `pull_requests.workspace_id`, `onConflictDoUpdate` on `pr_id`; `latestDoneRunAgentIds` | `server/src/modules/brief/repository.ts` | server-onion-architecture, drizzle-orm-patterns | AC-22, AC-26, AC-40 | B | typecheck; covered by `brief.it.test.ts` |
| T4 | Container getters `blast`, `smartDiff`; `BriefService.get/generate` per flow; deadline 60 s, `maxTokens` 1500, `resolveFeatureModel('risk_brief')`; never `intent.detect`; failure stores nothing | `server/src/platform/container.ts`, `server/src/modules/brief/service.ts` | server-onion-architecture | AC-3, 12, 13, 14, 15, 19, 21, 22, 23, 25, 26, 27, 28, 40 [Q8], 41 [Q8] | B | typecheck; `brief-service.test.ts` |
| T5 | Routes (GET, POST, Zod uuid params, rate limit) + registry line | `server/src/modules/brief/routes.ts`, `server/src/modules/index.ts` | fastify-best-practices | AC-2, 12, 40 | B | unit lane; `brief.it.test.ts` with Docker |
| T6 | Hooks `usePrBrief`, `useGenerateBrief` (`setQueryData` on success; cache untouched on error); new `brief.json` keys | `client/src/lib/hooks/brief.ts`, `client/messages/en/brief.json` | client-ui-architecture | AC-37, AC-12, AC-19 | C | client typecheck |
| T7 | Diff focus: pure `resolveFocusLine` (exact → nearest ≤ 20 → top); optional `focus {path, line, nonce}` through `DiffViewer`, `SmartDiffGroup`, `FileCard` (open + rAF scroll, rows get `data-new-line`); `DiffTab` `focus` prop; `PrDetailView` reads `?file`/`?line`, multi-key `setParams`, passes `onOpenFile` to `OverviewTab` | `client/src/components/diff-viewer/*`, `DiffTab/*`, `PrDetailView/PrDetailView.tsx` | client-ui-architecture, react-best-practices | AC-9, 10, 11 | C | typecheck; `diff-viewer/helpers.test.ts`, `DiffTab.test.tsx` |
| T8 | `PrBriefBlock` (states, banner from `reviews[0]`, summary, refresh → generate, cost chip [Q6], stale notice, missing list) replaces `PrBriefCard`; delete `PrBriefCard/`; update `OverviewTab.test.tsx` | `OverviewTab/OverviewTab.tsx`, `OverviewTab/_components/PrBriefBlock/*` | client-ui-architecture, react-best-practices | AC-1, 2, 3, 4, 13, 19, 24, 31, 32, 36, 39 [Q6] | C | typecheck; block + overview tests |
| T9 | `BriefRiskAreas` (button, `aria-expanded`, explanation, severity icon + text, file chips navigate), `BriefReviewFocus` (file:line chips navigate), `NotInDiffNotice` (`githubBlobUrl` at head SHA, no navigation); long paths ellipsis + `title` | `PrBriefBlock/_components/*` | client-ui-architecture, react-testing-library | AC-5, 6, 33, 34, 35, 38 [Q8], 42 | C | typecheck; component tests |
| T10 | Brief routes in `server/README.md` route map, Overview notes in `client/README.md`; `engineering-insights` for both modules | READMEs, INSIGHTS | engineering-insights | infra | D | all checks below |

Order: T1, then group B (T2 → T5) in parallel with group C (T6, T7, then T8 → T9), then T10.

## Test plan (for test-writer)

| AC-ID | Behaviour | File |
|---|---|---|
| AC-5, 6, 20 | Both copies parse a fixture; risk without refs / focus without line rejected | `server/test/brief-contract.test.ts` |
| AC-7, 8, 30 | Bogus, `./`, `b/`, different-case paths; empty risk dropped; 20 → 8 risks, 10 → 6 focus | `server/test/brief-helpers.test.ts` |
| AC-16, 17, 18 | Large fixture ≤ 8,000 tokens; trim order; no `@@`/hunk text in the prompt | helpers |
| AC-27, 28, 29 | Missing list with reasons; injection stays inside its fence | helpers |
| AC-3, 13, 14, 15, 19, 21, 25 | One call with `maxRetries: 0`, `timeoutMs`, `maxTokens: 1500`; no `intent.detect`; one log line, `cost_usd=unknown` when null; invalid output stores nothing → 502; model override followed; 2 parallel generates → 1 call | `server/test/brief-service.test.ts` |
| AC-2, 12, 22, 23, 26, 40, 41 | GET no row → null, 0 calls; GET stored → 0 calls; row has all AC-22 fields; changed head → `stale: true`; specs from reviewed agents else enabled; other workspace 404; zero files 422, 0 calls; merged PR regenerates | `server/test/brief.it.test.ts` |
| AC-10, 11 | `resolveFocusLine` exact / nearest / top; `scrollIntoView` on the target row | `diff-viewer/helpers.test.ts`, `DiffTab.test.tsx` |
| AC-1, 2, 36 | No heuristic card; Generate shown; no POST on mount; skeleton while pending | `OverviewTab.test.tsx`, `PrBriefBlock.test.tsx` |
| AC-4, 19, 24, 31, 32, 39 | Sections or missing list; error → retry, old brief kept; stale notice + Regenerate, no auto POST; banner = `reviews[0]` or hidden; chip = stored cost | `PrBriefBlock.test.tsx` |
| AC-9, 33, 34, 35, 38, 42 | `onOpenFile(path, line)`; `aria-expanded`; not-in-diff link has head SHA, no navigation; Enter works; full path as text | `BriefRiskAreas.test.tsx`, `BriefReviewFocus.test.tsx` |
| AC-37 | Every used key exists in `brief.json` | `PrBriefBlock.test.tsx` |

## Verification commands

- `cd server && pnpm typecheck && pnpm exec vitest run --exclude '**/*.it.test.ts'`
- `cd server && docker info && pnpm exec vitest run test/brief.it.test.ts` (a skip is not a pass)
- `cd client && pnpm typecheck && pnpm test`
- `diff server/src/vendor/shared/contracts/brief.ts client/src/vendor/shared/contracts/brief.ts`
- Manual demo: Generate → one `pr_brief.generate … llm_calls=1` line; reload adds no line; every shown path is in the PR files or the blast map.

## Technical decisions

- D1: no migration; metadata lives in the validated `json`, scoped by a pull join (`server/AGENTS.md` Migrations; `pr_intent` precedent).
- D2: the LLM call lives in the server service (as onboarding), not in reviewer-core — a single non-review call.
- D3: new container getters `blast`, `smartDiff` (onion rule: no deep import of another module's service).
- D4: tokens counted with the existing `container.tokenizer` (tiktoken); no new dependency.
- D5: a stale intent is still used as input; only a missing intent is listed.
- D6: diff focus is a generic optional prop on the shared viewer; it knows nothing about the brief.
- D7: GET returns `null` (not 404) when there is no brief, like intent.

## Risks & mitigations

- Transport retries could make a second call (AC-14) → log `attempts`.
- Shallow clone without PR files → fall back to `pulls.getDetail`, as blast does.
- `resolveForRun` logs through `input.log` → pass a pino-backed adapter (metadata only).
- Large caller list (global cap 20, server INSIGHTS 2026-12-02) → trimmed second anyway.
- Scroll racing async file expansion → open via `focus`, scroll in rAF after lines render.

## Out of scope (from the spec)

History block, version history, auto-generation on sync, posting to GitHub, editing the brief, e2e flow (optional).

## Execution mode

Recommendation: **multi-agent with two implementers** — T1 first; group B (server T2–T5) and group C (client T6–T9) share no files after T1; T10 last. A single-agent pass in task order also works on a tight budget.

## Cross-model review changes (applied)

Plan reviewed by a different model (Claude Sonnet reviewing the Claude Opus plan; see `review.md`). Verdict APPROVE WITH CHANGES; all findings applied below and take precedence over the tables above.

- **R1 (MAJOR, AC-14/15):** `attempts` only counts schema re-prompts; transport retries in `withRetry` (`server/src/platform/resilience.ts:46`, `adapters/llm/openai.ts:97`, `anthropic.ts:100`) are invisible. **Change T4:** add optional `transportRetries?: number` to `StructuredRequest` (`server/src/vendor/shared/adapters.ts`) and pass it to `withRetry` in the openai/anthropic adapters (backward compatible); the brief passes `transportRetries: 0` and `maxRetries: 0`, so one generation = one HTTP request. Regenerate after a 502 is user-initiated only (no client auto-retry: `retry: false` on the mutation).
- **R2 (MAJOR, AC-9/10):** `DiffTab` renders a flat `DiffViewer` until Smart Diff resolves, then remounts every `FileCard` inside `SmartDiffGroup`. **Change T7:** the focus is consumed only once the final layout is mounted (keyed on `path+line+nonce`, consumed by whichever `FileCard` mounts last); test with smart data arriving after the focus is set.
- **R3 (MAJOR, AC-9):** collapsed role groups (`SmartDiffGroup.tsx:25`, body not rendered when closed) and collapsed files (`FileCard.tsx:56`). **Change T7:** `SmartDiffGroup` opens when `focus.path` is among its files; `FileCard` forces `manualOpen=true` on a new focus nonce; tests for a boilerplate file and a collapsed file without findings.
- **R4 (MINOR):** `?file`/`?line` are cleared when switching to a non-diff tab; each click gets a fresh nonce so a second click on the same item scrolls again; a focus path not in `files` falls back to the diff top without throwing.
- **R5 (MINOR, AC-16):** the budget counts the whole request (system prompt + fences + user message), target ≤ 7,500 tiktoken tokens to leave margin under the 8,000 budget; log `input_tokens` and the provider's `tokens_in`; test with the real system prompt.
- **R6 (MINOR, AC-26):** skill-doc lookup is not copied from the executor's private `loadSkills`; the brief asks `container.projectContext` (add a small public method that resolves docs for a list of agent ids, reusing the existing agent/skill doc tables) and the brief repository exposes the repos row (`fullName`, `defaultBranch`) for `resolveForRun`.
- **R7 (MINOR, AC-7):** grounding uses the full blast set (not the trimmed prompt list); matching is normalised on both sides and the ref is rewritten to the canonical PR path so `?file=` equals `PrFile.path`.
- **R8 (MINOR):** T8 passes `repoFullName` and `headSha` down for `NotInDiffNotice`; removing `PrBriefCard` also removes its tests and unused `prReview.brief.*` keys only if no other importer uses them.
- **R9 (MINOR, tests):** add server tests: failed regenerate leaves the previous row unchanged; the head read at start is the one stored; caps enforced server-side; GET with a throwing LLM proves 0 calls, POST exactly 1; after a failed in-flight generation a second request runs again (entry cleared in `finally`).
- **R10 (MINOR, AC-40):** `getPull` (workspace-scoped) runs before blast/smart-diff; test "pr_files empty, GitHub detail has files" does not 422.
- **R11 (onion):** confirmed compliant; the latest-run query stays in the brief repository.
