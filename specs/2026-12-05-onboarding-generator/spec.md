# Feature spec: Onboarding Generator

- **ID:** 2026-12-05-onboarding-generator · **Status:** Approved · **Date:** 2026-12-05
- **Modules (expected):** server / client (shared contracts vendored in both copies); e2e optional

## Problem & goal (why)
A newcomer to an unfamiliar repository does not know where to start: what the system is, which files matter, how to run it, what to read first, what to pick up. The Onboarding Generator produces a five-part tour of an imported repository: architecture overview, critical paths, how to run locally, guided reading path, first tasks. Facts come deterministically from the index (`repoIntel.*`); one structured LLM call turns them into prose. It worked if, in the final demo, a freshly imported open-source repo yields a readable, grounded tour at one LLM call, with calls and cost visible in the logs, and an honest deterministic skeleton when the index is degraded or the call fails.

## Users & scenarios
- **S1 Happy path:** Given an imported, indexed repo, when the user opens its tour and presses Generate/Regenerate, then five sections appear, status "ready", model/tokens/cost shown.
- **S2 Viewing:** Given a stored tour, when the user reopens the page, then it renders instantly with no LLM call.
- **S3 Degraded index / no clone:** Given no usable index, then a deterministic skeleton with an honest status and reason is shown.
- **S4 LLM failure:** Given the call fails or returns invalid output, then the skeleton is shown with status `skeleton_llm_failed` and a reason; no retry loop.
- **S5 Huge repo:** Given a repo larger than the fact cap, then the tour says "based on top N of M files".
- **S6 Stale tour:** Given the index head sha moved after generation, then the tour is flagged stale.
- **S7 Share:** Given a tour, the user copies a workspace-scoped read-only link.
- **S8 Not generated yet:** Given an imported repo with no stored tour, an empty state offers a call to action.

## Scope
- In: tour for repos already imported in DevDigest; five sections; stored tour per repo; Regenerate; Share link; status chip; per-section grounding count; copy buttons; Settings model choice.
- Out (later features): tours for non-imported repos or by URL; Markdown export; executing commands; multi-language tours; retry/backoff policies.

## Context (current system, with evidence)
- The index exposes `IndexStatus = full | partial | degraded | failed` and degraded reasons `flag_off | index_failed | index_partial | repo_too_large | no_data` — `server/src/modules/repo-intel/types.ts:25-32`.
- Facade already has `getIndexState` (never throws, degraded row if absent) `service.ts:190-206`, `getTopFilesByRank` (excludes tests/configs/migrations) `service.ts:674-691`, `getCriticalPaths` (dependency chains, depth 2, 5 roots) `service.ts:698-741`, `getRepoMap` (degraded on flag off / no index) `service.ts:433-450`; the interface labels these as onboarding reading-path/critical-path fuel — `types.ts:165-171`.
- PageRank over the import graph exists; **hotness is 0** because the clone is shallow (`CLONE_DEPTH = 1`), `rank = pagerank` — `pipeline/rank.ts:4-7,49-52`. A hotness window constant exists but is unused — `constants.ts:50`.
- Index cap is 5000 files, so a very large repo is indexed `partial` or degraded — `constants.ts:42,46`.
- The facade has **no** stack / scripts / manifest / README collector; route facts exist only as per-file endpoints — `types.ts:137-172`, `service.ts:411-417`. Deterministic collection of these is new behaviour.
- Pattern to follow for a structured LLM call: resolve the workspace model, call once, log provider/model/tokens/cost, throw on failure, persist tokens and `costUsd` — `server/src/modules/intent/service.ts:104-184`; model resolution `settings/feature-models.ts:47-53`.
- A feature model `onboarding` ("Onboarding Tour", default `openrouter` / `deepseek/deepseek-v4-flash`, same default as `review_intent`) **already exists** — `server/src/vendor/shared/contracts/platform.ts:14-20,44-50`. No new setting id is needed.
- Sidebar item "Onboarding Tour" exists (`client/messages/en/shell.json:19`); `/onboarding` is the add-repo wizard, so the tour needs its own route. Repo-scoped client routes live under `repos/[repoId]/…` (`client/AGENTS.md` layout).
- Design: `/mnt/project-files/l05/design/onboarding-tour-1.png`, `-2.png`.

## Requirements (EARS)
| AC-ID | Criterion | Category | Priority |
|-------|-----------|----------|----------|
| AC-1 | The Onboarding Tour sidebar entry shall open the tour page of the selected repo at a route distinct from the add-repo wizard. | C2 | must |
| AC-2 | The tour page shall show the title "Onboarding for <repo>", the line "Generated from index of N files · last refreshed <relative time>", Regenerate, Share link and an "On this page" navigation. | C2 | must |
| AC-3 | The tour page shall render the five sections in this order, each collapsible and reachable by a stable anchor: Architecture overview, Critical paths, How to run locally, Guided reading path, First tasks. | C2 | must |
| AC-4 | While an imported repo has no stored tour, the tour page shall show an empty state with a call to action to generate it (or to index the repo first when no index exists). | C2 | must |
| AC-5 | When a stored tour is opened, the system shall serve it without any LLM call. | C5 | must |
| AC-6 | When Regenerate is pressed and the preconditions of AC-19 hold, the system shall make exactly one LLM call and replace the stored tour with the result. | C4 | must |
| AC-7 | The system shall collect stack, directory structure, routes and scripts deterministically through the repo-intel facade, without an LLM. | C4 | must |
| AC-8 | The system shall order the reading path by PageRank × (1 + hotness) over the import graph and list the top 10 files, excluding tests, generated and vendored files. | C3 | must |
| AC-9 | While the clone has no git history window, the system shall use hotness 0 and show a note that hotness is unavailable. | C6 | must |
| AC-10 | The system shall return the same reading path for the same index state and facts. | C3 | must |
| AC-11 | The Critical paths section shall list files with a one-line reason and an Open action each, derived from the highest-ranked dependency chains. | C2 | must |
| AC-12 | The architecture diagram shall be built deterministically from import edges between top-level directories; the LLM shall write prose only. | C4 | must |
| AC-13 | The How to run locally section shall show numbered commands from the repo's scripts/manifests/README, each with a copy button, and the system shall never execute them. | C2 | must |
| AC-14 | While the tour is in skeleton mode, the system shall hide the First tasks section; in ready mode it shall be produced by the LLM only. | C2 | must |
| AC-15 | The system shall cap the facts sent to the LLM to the top-ranked files with truncated scripts/routes and about 6,000 input tokens. | C5 | must |
| AC-16 | If the cap or the index limit excludes files, then the tour shall state "based on top N of M files". | C5 | must |
| AC-17 | If an LLM-proposed file path is absent from the index, then the system shall drop it from the tour. | C6 | must |
| AC-18 | Each section shall show "grounded in N files" where N counts verified files it cites. | C2 | should |
| AC-19 | While the index status is `full` or `partial` and stack and scripts facts exist, when a tour is generated, the system shall make the LLM call; otherwise it shall make none. | C6 | must |
| AC-20 | If the index is degraded, failed, absent or lacks stack/scripts facts, then the system shall store and show a deterministic skeleton (default-branch tree, manifests, README) with status `skeleton_index_degraded`, a reason, and rank/hotness parts labelled unavailable. | C6 | must |
| AC-21 | If the LLM call fails, times out or returns output that does not match the structured schema, then the system shall show the skeleton with status `skeleton_llm_failed` and a reason, and shall not retry automatically. | C6 | must |
| AC-22 | The tour shall display a status chip: `ready`, `skeleton_index_degraded` or `skeleton_llm_failed`, distinguishing AI-enhanced from deterministic, and for ready tours the model, tokens and cost. | C2 | must |
| AC-23 | The system shall store one tour per repo with the indexed head sha, status, reason, model, tokens and cost, and a stale flag. | C3 | must |
| AC-24 | When the repo's indexed head sha differs from the stored tour's sha, the tour page shall mark the tour stale. | C6 | must |
| AC-25 | When a generation finishes, the system shall write one log line with LLM call count, tokens in/out and cost (unknown cost shown as unknown, never $0.00). | C5 | must |
| AC-26 | While a generation is in flight for a repo, the system shall reject or coalesce a second generation for that repo, so at most one LLM call runs. | C6 | must |
| AC-27 | The Share link shall be a read-only URL that only members of the same workspace can open; any other caller shall get not found. | C5 | must |
| AC-28 | When Open is pressed, the system shall open the GitHub blob for that file at the indexed head sha. | C2 | must |
| AC-29 | The system shall treat README and manifest text as untrusted data and redact secret-looking values before the LLM call and from stored output. | C5 | must |
| AC-30 | The system shall use the workspace's `onboarding` feature-model choice, defaulting to `openrouter` / `deepseek/deepseek-v4-flash`. | C4 | must |
| AC-31 | While a generation runs, the page shall show a loading state; when it ends in any status, the page shall show that status without a blank or error-only screen. | C2 | must |
| AC-32 | A stored tour shall load in under 2 s (p95) on a repo indexed with up to 5000 files; a generation shall finish or fail within 60 s. | C5 | should |
| AC-33 | The tour UI shall be keyboard operable, expose section expanded/collapsed state to assistive technology, and not convey status by colour alone; all strings shall be English from the message catalog. | C5 | should |

## Data (what, not how)
- Tour (one per repo, workspace-scoped): status, status reason, indexed head sha, files indexed / files total, five sections (prose, diagram edges, file lists with reasons, commands, tasks), model, tokens in/out, cost, generated at, stale flag — stored; stale and "refreshed ago" — derived.
- Facts bundle (stack, structure, routes, scripts, ranked files, hotness) — derived, capped, not stored beyond what the sections need.
- Structured LLM output: five sections, validated against a schema.

## Edge cases & failure behaviour
- Not imported / other workspace → not found (AC-27). No stored tour → AC-4. Degraded/no clone → AC-20. LLM failure → AC-21. Huge repo → AC-15, AC-16. Shallow clone → AC-9. Hallucinated path → AC-17. Prompt injection / secrets in README → AC-29. Double click → AC-26. Index moved → AC-24. Unknown cost → AC-25.

## Clarifications
| # | Category | Question | Answer | Date |
|---|----------|----------|--------|------|
| Q1 | C1 | Scope: which repos? | Only repos already imported; demo imports the unfamiliar repo first; empty state with CTA | 2026-12-05 (user) |
| Q2 | C5 | Very large repo? | Facts capped (top-N, truncated, ~6k tokens); "based on top N of M files" | 2026-12-05 (user) |
| Q3 | C6 | No full clone/index? | Deterministic skeleton from tree + manifests + README; LLM only if stack and scripts facts exist | 2026-12-05 (user) |
| Q4 | C3 | Persistence/cost? | Stored per repo with sha + stale flag; viewing free; Regenerate = one call; tokens/cost logged and persisted; workspace-scoped share URL | 2026-12-05 (user) |
| Q5 | C4 | Model/degradation? | Feature-model setting default = review_intent default; three statuses with reasons; no retry. Spec note: the `onboarding` id already exists with that default, so it is reused (platform.ts:44-50) | 2026-12-05 (user) |
| Q6 | C3 | Reading path formula, size, exclusions | PageRank × (1 + hotness), top 10, exclude tests/generated/vendored; hotness 0 with note | default accepted by user 2026-12-05 |
| Q7 | C2 | Diagram source | Deterministic from top-level directory import edges; LLM prose only | default accepted by user 2026-12-05 |
| Q8 | C2 | Open action | GitHub blob at indexed sha | default accepted by user 2026-12-05 |
| Q9 | C2 | First tasks | LLM-only, hidden in skeleton | default accepted by user 2026-12-05 |
| Q10 | C5 | Language, anchors, route | English; stable anchors; `/repos/:repoId/tour`, sidebar points at it | default accepted by user 2026-12-05 |
| Q11 | C5 | Commands, copy | Copy buttons only, never executed | default accepted by user 2026-12-05 |
| Q12 | C6 | Hallucinated paths, untrusted text, concurrency | Verify against index and drop; README/manifests untrusted; secrets redacted; one generation per repo | default accepted by user 2026-12-05 |
| Q13 | C2 | UX proposals | Status chip and per-section grounding count accepted; Markdown export out of scope | 2026-12-05 (user) |
| Q14 | C6 | Reconciling Q3 and Q5: when is the LLM called? | Interpretation recorded here: LLM only for index `full`/`partial` plus stack and scripts facts (AC-19); otherwise skeleton_index_degraded | default accepted by user 2026-12-05 |

## Design analysis
- **Gaps:** design shows only the ready state. Added: empty, loading, stale, skeleton, failed, partial ("top N of M"), not found. The design shows a 12,450-file index, above the 5000-file index cap (`constants.ts:42`), so "N files" must be the indexed count with the total shown (AC-2, AC-16). First tasks is not in the screenshots (AC-14).
- **Corner cases:** shallow clone (AC-9), renamed or missing files (AC-17), prompt injection and secrets (AC-29), concurrent regenerate (AC-26), moved head (AC-24), unknown pricing (AC-25), monorepos with several stacks (facts capped, AC-15).
- **Module communication:**
```mermaid
sequenceDiagram
  participant UI as client tour page
  participant API as server onboarding
  participant RI as repoIntel facade
  participant LLM as LLM provider
  UI->>API: GET tour (stored, no LLM)
  UI->>API: POST regenerate
  API->>RI: index state, ranked files, chains, stack, scripts
  alt index usable and facts exist
    API->>LLM: one structured call (capped facts)
    LLM-->>API: five sections or failure
  end
  API-->>UI: ready or skeleton status + tokens/cost, logged
```
- **UX proposals (accepted):** status chip; per-section grounding count.

## Non-functional requirements
- Latency: AC-32. Cost/scale: AC-5, AC-6, AC-15, AC-25. Security/privacy: AC-27, AC-29. i18n/a11y: AC-33. Reliability: AC-20, AC-21, AC-26.

## Traceability
| AC-ID | Scenario | Design element | Verification hint |
|-------|----------|----------------|-------------------|
| AC-1 | S1 | Sidebar item | Click entry, URL is the repo tour route, not the wizard |
| AC-2 | S1 | Header | Component test: title, meta line, buttons, nav |
| AC-3 | S1 | Section cards, On this page | Anchors present in order; collapse toggles |
| AC-4 | S8 | Gap: empty state | Repo without tour shows CTA |
| AC-5 | S2 | Viewing | GET with fake LLM: zero calls |
| AC-6 | S1 | Regenerate | POST with mock LLM: call count = 1, tour replaced |
| AC-7 | S1 | Facts | Unit: facts from fixture repo, no LLM called |
| AC-8 | S1 | Reading path | Unit: fixed graph, order = PR × (1+hotness), 10 items, tests excluded |
| AC-9 | S3 | Reading path note | Shallow fixture: hotness 0 and note shown |
| AC-10 | S1 | Reading path | Two runs equal |
| AC-11 | S1 | Critical paths | Rows with reason and Open |
| AC-12 | S1 | Box diagram | Diagram edges from fixture dir edges; absent from LLM schema |
| AC-13 | S1 | Run locally | Numbered, copy writes clipboard; no exec call |
| AC-14 | S3, S1 | First tasks | Hidden in skeleton, visible in ready |
| AC-15 | S5 | Gap: large data | Prompt token estimate <= ~6k on big fixture |
| AC-16 | S5 | Caption | Text "based on top N of M files" |
| AC-17 | S1 | Open / paths | Mock LLM returns bogus path; dropped |
| AC-18 | S1 | Section footer | Count equals verified cited files |
| AC-19 | S3 | Gap | Degraded or no scripts: LLM mock calls = 0 |
| AC-20 | S3 | Gap: skeleton | Status and reason shown; rank parts "unavailable" |
| AC-21 | S4 | Gap: error | Mock failure/invalid JSON: status skeleton_llm_failed; call count = 1 |
| AC-22 | S1, S3, S4 | Chip | Chip text per status; tokens/cost on ready |
| AC-23 | S2, S6 | Meta line | Row per repo with sha, status, cost (integration test) |
| AC-24 | S6 | Gap: stale | Change head sha, stale banner |
| AC-25 | S1 | Logs (demo) | Capture log line: calls, tokens, cost |
| AC-26 | S1 | Regenerate | Two parallel POSTs: one LLM call |
| AC-27 | S7 | Share link | Other workspace gets 404 |
| AC-28 | S1 | Open | Link URL contains indexed sha |
| AC-29 | S1 | Untrusted input | Fixture README with injection and key: prompt/output redacted |
| AC-30 | S1 | Settings | Override changes the model passed; default asserted |
| AC-31 | S1 | Gap: loading | Spinner during pending request |
| AC-32 | S2 | n/a | Timing test with fixture |
| AC-33 | S1 | All | Role/aria-expanded checks, message keys in catalog |

## Success metrics
- Demo repo tour: exactly 1 LLM call, cost logged, 0 calls on reopen.
- 100% of cited files exist in the index.
- Every non-ready tour shows a status and reason.
