# Implementation plan: Onboarding Generator

- **Spec:** `specs/2026-12-05-onboarding-generator/spec.md` (status: Approved)
- **Author:** implementation-planner (opus) · 2026-12-05

## Requirement check

Nothing blocks the plan. Each row goes to the user as a non-blocking question
or a recommendation.

| AC-ID | Issue | Question or recommendation | Suggested answer |
|---|---|---|---|
| AC-23 vs Data | Contradictory: AC-23 stores the stale flag, Data derives it | Derive `is_stale` in the DTO (precedent `pr_intent`, server/INSIGHTS 2026-11-29) | Derived: stored `head_sha` ≠ `getIndexState().lastIndexedSha` |
| AC-16 | N and M are not defined | N = files whose facts reached the tour (top-K after the cap); M = files in the default-branch tree; show the caption only when N < M | Accept |
| AC-2 | "index of N files" vs the 5,000-file cap (design shows 12,450) | Header shows `files_indexed`; the total goes in the AC-16 caption | Accept |
| AC-13 | The LLM could invent commands | Recommendation (needs user OK): code extracts candidate commands; the LLM may only pick and order them by exact match; anything else is dropped | Accept |
| AC-12 | Mermaid would need a dependency | Recommendation (needs user OK): render directory edges as plain CSS boxes and arrows | Accept (no new deps) |
| AC-27 | No share-token model exists | Recommendation (needs user OK): share URL `/repos/:repoId/tour?view=shared`; workspace auth returns 404 outside the workspace; the shared view hides Regenerate | Accept |
| AC-26 | Coalescing across processes | In-process `Map<repoId, Promise>`; the app runs one local API process | Accept; multi-instance out of scope |
| AC-32 | p95 latency cannot be tested in unit CI | One bounded timing assertion in the `.it` test plus the manual demo | Accept ("should") |
| AC-21 / AC-6 | `StructuredResult.attempts` (`server/src/adapters/mocks.ts:103`) suggests internal retries | Confirm before T5 (Research needed) | Pass a single-attempt option or wrap the call |

## Approach

A new `onboarding` server module reads deterministic facts through one new
repo-intel facade method. Pure helpers compute the reading path, the directory
diagram, the commands, the capped prompt facts, redaction, grounding and the
skeleton. The service checks the AC-19 preconditions, makes zero or one
structured LLM call, and stores the whole tour as validated JSON in the
existing `onboarding` table. A new client route `/repos/[repoId]/tour` renders
it.

## AC coverage

| AC-ID | Tasks | Tests |
|---|---|---|
| AC-1 | T6 | `client/src/components/app-shell/helpers.test.ts` |
| AC-2, AC-3 | T7 | `OnboardingTourView.test.tsx` |
| AC-4, AC-31 | T6, T7 | `OnboardingTourView.test.tsx` |
| AC-5, AC-6, AC-19, AC-21, AC-26, AC-30 | T5 | `server/test/onboarding.it.test.ts` |
| AC-7 | T2 | `server/test/repo-intel-onboarding-facts.test.ts` |
| AC-8, AC-9, AC-10, AC-12, AC-15, AC-16, AC-17 | T3 | `server/test/onboarding-helpers.test.ts` |
| AC-11, AC-28 | T3, T7 | helpers test, `TourSections.test.tsx` |
| AC-13 | T2, T3, T7 | helpers test, `TourSections.test.tsx` |
| AC-14, AC-18 | T3, T7 | helpers test, `TourSections.test.tsx` |
| AC-20 | T3, T5, T7 | helpers test, it test, view test |
| AC-22 | T1, T7 | `StatusChip.test.tsx` |
| AC-23, AC-24 | T1, T5, T7 | it test, view test |
| AC-25 | T5 | it test (captured logger) |
| AC-27 | T5, T7 | it test (workspace B → 404), view test |
| AC-29 | T3, T5 | helpers test, it test |
| AC-32 | T5 | it test (bounded timing) |
| AC-33 | T6, T7 | view and section tests |

## Context & evidence

- `onboarding` table exists (repo_id PK → repos, `json` jsonb, generated_at; no workspace column) — `server/src/db/schema/context.ts:120-126`.
- Server guidance: jsonb for display-only data — `server/AGENTS.md` (Migrations).
- Prompt template exists but asks for mermaid and `routes_and_apis`, which conflicts with AC-12 → rewrite — `server/src/prompts/onboarding.system.md:1-45`, loader `server/src/platform/prompts.ts:24-42`.
- Structured call: `server/src/modules/conventions/service.ts:60-77` (`llm.completeStructured`); cost/tokens/persistence: `server/src/modules/intent/service.ts:104-167`; model: `settings/feature-models.ts:47-53`; default `onboarding` model: `server/src/vendor/shared/contracts/platform.ts:44-50`.
- Facade: `getIndexState` `repo-intel/service.ts:190-206`, `getTopFilesByRank` `:674-691`, `getCriticalPaths` `:698-741`, junk patterns `:748`, `getFileFacts` `:411`; interface `types.ts:137-172`.
- `rank = pagerank`, `hotness = 0` (shallow clone) — `pipeline/rank.ts:49-52`; 5000-file cap — `constants.ts:42`.
- Git port `readFile`, `listFilesAt`; mock LLM records `calls`, throws on schema failure — `server/src/adapters/mocks.ts:90-106,305,318`.
- Registry `server/src/modules/index.ts:29-43`; nav `client/src/vendor/ui/nav.ts:21-28`; `activeKeyFor` maps `/onboarding` (wizard) — `client/src/components/app-shell/helpers.ts:29`; label `client/messages/en/shell.json:19`.
- Applicable INSIGHTS: tables without workspace column scoped by join, `is_stale` in the DTO; MockGit `''` = absent; Zod body errors → 422; `.it` needs Docker; cross-workspace tests override `auth`; both vendored copies; new messages namespace needs no registration; `formatUsd` never `$0.00`; mock `next/navigation`; `IconBtn` needs `label`.

## Modules touched

| Module | Why | Checks to run |
|---|---|---|
| server | facade method, onboarding module, prompt, contracts | `pnpm typecheck`, unit, `.it` with Docker |
| client | route, components, hooks, nav, messages, contracts | `pnpm typecheck`, `pnpm test` |

## Design

- **Data model (no migration):** `onboarding.json` holds `OnboardingTourStored` (Zod): `version`, `status` (`ready | skeleton_index_degraded | skeleton_llm_failed`), `reason`, `head_sha`, `files_considered` (N), `files_total` (M), `files_indexed`, `hotness_available`, `sections` { `architecture`: prose + diagram `{nodes, edges: {from, to, weight}}`; `critical_paths` `{path, reason}[]`; `run_locally` `{command, note}[]`; `reading_path` `{path, score, why}[]`; `first_tasks` `{title, detail, paths}[] | null`; each with `grounded_count` }, `model`, `provider`, `tokens_in`, `tokens_out`, `cost_usd | null`, `generated_at`. Invalid row on read = no tour.
- **API** (snake_case, workspace via `repos.workspace_id`, else 404): `GET /repos/:repoId/onboarding` → `{ tour: OnboardingTour | null, index: { status, files_indexed, head_sha } }` (adds `is_stale`, `repo_full_name`; no LLM call). `POST /repos/:repoId/onboarding/generate` → `OnboardingTour` (synchronous, 60 s bound, coalesced per repo).
- **Facade:** `getOnboardingFacts(repoId)` → index state, ranked rows `{path, pagerank, hotness}`, top-level directory edges, endpoints of ranked files, tree (`listFilesAt` on the default branch), manifests + README text, parsed stack and scripts. Never throws; degrades to empty parts.
- **Service flow:** facts → precheck (status `full`/`partial` and stack + scripts present; else skeleton with reason `index_<status>` / `no_stack_or_scripts`) → cap + redact → one `completeStructured` call (60 s timeout) → ground (drop unknown paths/commands) → upsert → one pino line `onboarding.generate repo=… status=… llm_calls=0|1 tokens_in tokens_out cost_usd=<n|unknown>`.
- **Prompt:** rewrite `server/src/prompts/onboarding.system.md` for five prose-only sections (no diagram, English, untrusted-data rule); facts in the user message via `wrapUntrusted()`.
- **UI:** `repos/[repoId]/tour/page.tsx` (thin) → `_components/OnboardingTourView` with `TourHeader`, `OnThisPage`, `StatusChip`, `TourSection` (`aria-expanded`, anchors `architecture-overview`, `critical-paths`, `how-to-run-locally`, `guided-reading-path`, `first-tasks`), `DirDiagram`, `CommandList` (copy), `FileRow` (Open = `https://github.com/<full_name>/blob/<head_sha>/<path>`); states empty / loading / stale / skeleton; hooks `src/lib/hooks/onboarding.ts`; strings `messages/en/onboarding.json`.

## Tasks (execute in order, one commit each)

| # | Task | Files | Skill(s) | Covers (AC-ID) | Parallel group | Done when |
|---|---|---|---|---|---|---|
| T1 | Zod contracts `OnboardingTour`, `OnboardingTourStored`, `OnboardingStatus`, `OnboardingGetResponse` in both copies + index exports | `{server,client}/src/vendor/shared/contracts/onboarding.ts`, both `index.ts` | zod | infra → AC-22, AC-23 | A | both typechecks |
| T2 | Facade `getOnboardingFacts`: repository reads ranked rows (pagerank, hotness), edges, file facts; pure manifest parser for stack and scripts (`package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `Makefile`, `docker-compose.yml`, README) | `repo-intel/service.ts`, `repo-intel/types.ts`, `repo-intel/repository.ts`, new `repo-intel/onboarding-facts.ts` | server-onion-architecture | AC-7, AC-12, AC-13 | B | typecheck; no LLM import |
| T3 | Pure helpers: reading path `pagerank × (1 + hotness)`, top 10, exclusions, path tie-break; directory diagram; command candidates; fact cap (top 50 files, ~6k tokens); redaction; grounding + counts; skeleton builder; DTO with `is_stale` | `server/src/modules/onboarding/{helpers,constants}.ts` | server-onion-architecture, typescript-expert | AC-8, AC-9, AC-10, AC-11, AC-12, AC-14, AC-15, AC-16, AC-17, AC-18, AC-20, AC-29 | B | typecheck |
| T4 | Rewrite the prompt template; LLM output schema `OnboardingLlmOutput` (prose, reasons, picks, first_tasks; no diagram) | `server/src/prompts/onboarding.system.md`, `onboarding/llm-schema.ts` | zod | AC-12, AC-14, AC-29 | B | typecheck |
| T5 | `OnboardingRepository` (join on `repos.workspace_id`, upsert) + `OnboardingService` (get, generate with coalescing, AC-19 gate, single call, timeout, failure → skeleton, log line, `resolveFeatureModel('onboarding')`) | `onboarding/{repository,service}.ts` | server-onion-architecture, fastify-best-practices | AC-5, AC-6, AC-19, AC-20, AC-21, AC-23, AC-24, AC-25, AC-26, AC-30, AC-32 | B | typecheck |
| T6 | Routes + registry line | `onboarding/routes.ts`, `server/src/modules/index.ts` | fastify-best-practices | AC-5, AC-6, AC-27 | B | typecheck, unit lane |
| T7 | Client hooks, `onboarding.json` strings, nav `onboarding-tour` → `/repos/:repoId/tour` (WORKSPACE, after pulls), `activeKeyFor` `/tour` (drop `/onboarding`), thin page, view with empty/loading/error states | `client/src/lib/hooks/onboarding.ts`, `client/messages/en/onboarding.json`, `client/src/vendor/ui/nav.ts`, `client/src/components/app-shell/helpers.ts`, `client/src/app/repos/[repoId]/tour/**` | client-ui-architecture, react-best-practices, next-best-practices | AC-1, AC-4, AC-31, AC-33 | C | client typecheck |
| T8 | Tour components: header + meta, OnThisPage, sections, StatusChip, stale banner, "based on top N of M", hotness note, DirDiagram, CommandList copy, FileRow Open, grounded count, First tasks hidden in skeleton, shared view hides Regenerate | `.../tour/_components/*` | client-ui-architecture, react-best-practices | AC-2, AC-3, AC-11, AC-13, AC-14, AC-16, AC-18, AC-22, AC-24, AC-27, AC-28, AC-33 | C | typecheck |
| T9 | Docs: server and client README route maps, `engineering-insights` | `server/README.md`, `client/README.md`, both `INSIGHTS.md` | engineering-insights | infra | D | both modules green |

Order: T1 → (B: T2→T6 ∥ C: T7→T8) → T9.

## Test plan (for test-writer, derived from the AC)

| AC-ID | Behaviour | Test file |
|---|---|---|
| AC-7 | Fixture manifests + README → stack and scripts; no LLM call | `server/test/repo-intel-onboarding-facts.test.ts` |
| AC-8, AC-10 | Ranked rows: order = pr × (1 + h), 10 items, tests/vendored/generated excluded, two runs equal | `server/test/onboarding-helpers.test.ts` |
| AC-9 | All hotness 0 → `hotness_available=false` | helpers |
| AC-12 | Directory edges from file edges; LLM schema has no diagram key | helpers |
| AC-13 | Unknown LLM command dropped; commands only from candidates | helpers |
| AC-14, AC-20 | Skeleton: `first_tasks=null`, status + reason, rank parts unavailable | helpers |
| AC-15, AC-16 | Big fixture: prompt ≤ ~6k tokens; N < M recorded | helpers |
| AC-17, AC-18 | Bogus path dropped; `grounded_count` = verified paths | helpers |
| AC-29 | README with injection line and `sk-…`/`ghp_…`: prompt and stored JSON redacted, README wrapped untrusted | helpers + it |
| AC-5 | GET with stored tour → 0 LLM calls | `server/test/onboarding.it.test.ts` |
| AC-6, AC-30 | POST → exactly 1 call, row replaced, model = override else default | it |
| AC-19 | Degraded index or no scripts → 0 calls, `skeleton_index_degraded` | it |
| AC-21 | Mock throws / invalid output → `skeleton_llm_failed`, calls = 1 | it |
| AC-23, AC-24 | Row has sha, status, model, tokens, cost; changed index sha → `is_stale` | it |
| AC-25 | One log line with `llm_calls`, tokens; cost `unknown` when null | it |
| AC-26 | Two parallel POSTs → 1 call | it |
| AC-27 | Workspace B GET/POST → 404 | it |
| AC-32 | Stored GET < 2 s; generation bounded by the 60 s timeout | it |
| AC-1 | `activeKeyFor('/repos/x/tour')` = onboarding-tour; `/onboarding` is not | `client/src/components/app-shell/helpers.test.ts` |
| AC-2, AC-3, AC-4, AC-31 | Title, meta, buttons, nav order + anchors; empty CTA; spinner while pending | `OnboardingTourView.test.tsx` |
| AC-11, AC-13, AC-14, AC-18, AC-28 | Rows with reason + Open href with sha; numbered commands + copy; First tasks hidden in skeleton; "grounded in N files" | `TourSections.test.tsx` |
| AC-22, AC-33 | Chip text per status; model/tokens/cost only when ready; `aria-expanded`; message keys exist | `StatusChip.test.tsx`, section test |

## Verification commands

- `cd server && pnpm typecheck && pnpm exec vitest run --exclude '**/*.it.test.ts'`
- `cd server && pnpm exec vitest run test/onboarding.it.test.ts` (Docker; a skip is not a pass)
- `cd client && pnpm typecheck && pnpm test`
- `diff server/src/vendor/shared/contracts/onboarding.ts client/src/vendor/shared/contracts/onboarding.ts`
- Manual demo: import an unfamiliar OSS repo → Generate → log line `onboarding.generate … llm_calls=1 … cost_usd=` → reopen → no new `llm_calls=1` line.

## Technical decisions

- D1: no migration — metadata in validated `json`, scoped by the `repos` join (display-only data).
- D2: facts collected in repo-intel (`getOnboardingFacts`) with pure parsing in `onboarding-facts.ts` (AC-7 needs the facade; no pipeline internals from other modules).
- D3: reading path reordered in pure onboarding helpers from facade rows, path tie-break (AC-10).
- D4: the LLM never decides structure — order, files, commands and diagram are deterministic; the LLM writes prose, reasons and first tasks; every path and command is re-verified.
- D5: in-process promise map for coalescing.
- D6: Open URL built on the client from `repo_full_name` + `head_sha`.

## Risks & mitigations

- Adapter may retry internally (2 calls) → confirm (Research), single-attempt option or wrapper.
- Old template text used elsewhere → grep `onboarding.system.md` before rewriting.
- `listFilesAt` fails without a clone → skeleton with reason `no_clone`, never a 500.
- `MockGitClient.readFile` returns `''` → treat as absent.
- `activeKeyFor` change may affect existing tests → update them in T7.

## Out of scope (from the spec)

- Tours for non-imported repos / by URL · Markdown export · executing commands · multi-language tours · retry/backoff.

## Research needed

- Does `StructuredRequest` support max attempts and an `AbortSignal`/timeout; does the real adapter retry on schema failure? (`server/src/vendor/shared` LLMProvider, `server/src/adapters/llm/*`)
- Exported token estimator in reviewer-core for the ~6k cap? Fallback chars/4.
- Existing secret-redaction helper? Otherwise add one in onboarding helpers.
- Exact `listFilesAt` arguments on `GitClient`.

## Open questions (non-blocking)

- Q1–Q8 = the Requirement check rows above (suggested answer in each row).

## Execution mode

Run in **multi-agent** mode (T1, then group B ∥ group C, then T9) or a
**single-agent** pass? Recommendation: **multi-agent** — after T1 the server
chain (T2–T6) and the client chain (T7–T8) share no files; two implementers in
parallel, Sonnet reviewers, 9 tasks.

## Cross-model review (Sonnet on the Opus plan) — APPROVE_WITH_CHANGES

Applied changes (binding for implementer):

1. **MAJOR, T5 (AC-6, AC-21, AC-25):** the adapters re-prompt on schema
   failure (`maxRetries ?? 2`, `server/src/adapters/llm/openai.ts:90-96`,
   `anthropic.ts:92-99`) and wrap each attempt in `withRetry` for transport
   errors (`server/src/platform/resilience.ts:46-47`). Call
   `completeStructured` with `maxRetries: 0` and `timeoutMs: 60_000`
   (`StructuredRequest`, `server/src/vendor/shared/adapters.ts:62-63`). "One
   LLM call" = one `completeStructured` invocation with no schema re-prompt;
   transport-level retries inside `withRetry` are documented in the log line
   (`attempts` from `StructuredResult`).
2. **MAJOR, T3 (AC-29):** reuse `redactSecrets()` from
   `server/src/platform/redact.ts`; no new helper. Test that the stored JSON is
   redacted too.
3. **MINOR, T3 (AC-15):** the service injects `container.tokenizer.count`
   into the pure cap helper (pattern `server/src/modules/skills/import.ts:209`).
4. **MINOR, T1:** `contracts/knowledge.ts:28-47` already exports a legacy
   `Onboarding` type; the new `OnboardingTour*` names do not collide — new file
   + one barrel line per copy.
5. **MINOR, T2:** tree = `resolveBranch(repo, defaultBranch)` →
   `listFilesAt(repo, sha)`; both reject without a clone → `no_clone` skeleton.
6. **MINOR, AC-23:** `is_stale` is derived in the DTO (not stored).
7. **MINOR:** `wrapUntrusted` lives in `server/src/platform/prompt.ts:8`.
