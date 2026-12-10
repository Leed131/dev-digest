# Plan: Eval Pipeline (L06 homework)

Spec: [`specs/eval-pipeline.md`](../../specs/eval-pipeline.md) (SPEC-2026-12-10-eval-pipeline).
Base branch: `lesson-6-lab/evals-start` (the L06 template). Work branch: `claude/project-thread-f6ukxm`.
Modules touched: `server`, `client` (reviewer-core is reused, not changed).

Status: **draft — waiting for approval before any code.**

## 0. Decisions taken in the plan

| # | Decision | Why |
|---|---|---|
| D1 | Keep the template tables `eval_cases` / `eval_runs`, extend them with a **new** drizzle migration; add `eval_run_results`. | Template rule: schema comes from the template; existing migrations are never edited. |
| D2 | Template `eval_runs` is per case (`case_id NOT NULL`). Re-shape it into a **suite run**: add agent/run columns, drop `case_id` (no code or data uses it yet). Per-case rows go to `eval_run_results`. | Assignment: run = snapshot of a set; results per case. |
| D3 | Expectations live in `eval_cases.expected_output` (jsonb array of `EvalExpectation`), not a separate table. | One case → few expectations; the editor shows them as one JSON (design 6). |
| D4 | Snapshot = `eval_runs.cases_snapshot` jsonb copied in the same transaction as the insert. | AC-16, simple to test. |
| D5 | Dataset version = first 8 hex of sha256 over canonical JSON of active cases (id, diff, expectations), sorted by id. | Deterministic, no counter table. |
| D6 | Run executes in-process in background (like review runs); client polls `GET /eval-runs/:id` every 2 s while `running`. No SSE. | Smallest thing that works; reviews already prove the pattern. |
| D7 | New contracts in a new file `contracts/eval-pipeline.ts`, byte-identical in server and client except `.js` import suffixes; a test compares them. Template `eval-ci.ts` eval shapes stay untouched (unused). | Vendored copies already drift; the new file must not. |
| D8 | Curated dataset = 8 fixture diffs + expectations in `server/src/modules/evals/fixtures/curated-cases.ts`, loaded by `pnpm db:seed:evals` onto the seeded "Security Reviewer" agent. | ≥ 8 cases reproducible without a model. |

## 1. Server — schema and migration (AC-6, 14, 21, 38)

1. `server/src/db/schema/eval.ts`
   - `eval_cases` + `status` (`draft|active|disabled`, default `active`), `source_finding_id` uuid FK → findings **on delete set null**, `created_at`, `updated_at`; unique (`owner_id`, `source_finding_id`).
   - `eval_runs` − `case_id`, `actual_output`, `pass`; + `workspace_id`, `owner_kind`, `owner_id` (agent), `scope` (`suite|case`), `status`, `started_at` (rename semantics of `ran_at` kept as start), `finished_at`, `dataset_version`, `prompt_version`, `provider`, `model`, `config_snapshot` jsonb, `cases_snapshot` jsonb, `cases_passed`, `cases_total`, `invalid_citations`, `grounding_pass_rate`, `tokens_in`, `tokens_out`, `error`. Keep `recall`, `precision`, `citation_accuracy` (= grounding pass rate, template name), `duration_ms`, `cost_usd`. Index (`owner_id`, `started_at desc`).
   - `eval_run_results` (new): `id`, `run_id` FK cascade, `case_id` (no FK — case may be deleted), `case_name`, `status`, `findings` jsonb, `dropped` jsonb, `matched` jsonb, `false_positives` jsonb, `tokens_in`, `tokens_out`, `cost_usd`, `duration_ms`, `error`.
2. `pnpm db:generate` → new migration `0012_*.sql` (review the SQL by hand: drop column only on `eval_runs`).

## 2. Shared contracts (AC-5, 40)

`server/src/vendor/shared/contracts/eval-pipeline.ts` + identical client copy, exported from both `index.ts`:
`EvalExpectationKind`, `EvalExpectation`, `EvalCaseStatus`, `EvalCaseRecord`, `EvalCaseUpsert`, `EvalCaseDraft`, `EvalRunConfig`, `EvalMetrics`, `EvalRunScope`, `EvalRunStatus`, `EvalRunSummary`, `EvalCaseResult`, `EvalRunDetail`, `EvalAgentOverview`, `EvalPipelineDashboard`. (Names avoid clashes with the template's `EvalCase` / `EvalRun` / `EvalDashboard`.)

## 3. Server — `modules/evals` (onion: routes → service → repository; pure domain in `scoring.ts`)

| File | Content | AC |
|---|---|---|
| `scoring.ts` | pure: `normalizePath`, `overlaps`, `scoreCase(case, grounded, rawCount)`, `aggregate(results)`; no imports from platform/adapters | 24–27 |
| `dataset.ts` | pure: `datasetVersion(cases)`, `buildSnapshot(rows)` | 14, 16 |
| `case-draft.ts` | finding + PR diff → `EvalCaseDraft` (file slice via reviewer-core `sliceDiff`, 200 KB guard) | 3, 4, 8, 9 |
| `repository.ts` | Drizzle CRUD for cases, runs, results; `createRunWithSnapshot` in a transaction; `markStaleRuns` | 6, 12–14, 16, 22 |
| `runner.ts` | `EvalRunner.execute(runId)`: per snapshot case → `reviewPullRequest({ systemPrompt, skills, diff, llm, model, strategy })` → score → insert result; aggregate → complete run; per-case errors isolated | 15, 19–21 |
| `service.ts` | `previewFromFinding`, `createCase`, `updateCase`, `deleteCase`, `listCases(agent)` (+ latest result per case), `startRun(agent, scope, caseId?)` (409/422 guards, config snapshot from agent + linked skills), `getRun`, `listRuns`, `dashboard`, `runAll`, `promote(runId)` | 6–23, 29–30, 37 |
| `routes.ts` | `POST /findings/:id/eval-case/preview`, `GET/POST /agents/:id/eval-cases`, `PATCH/DELETE /eval-cases/:id`, `POST /agents/:id/eval-runs` (body `{ scope?, case_id? }`, 202), `GET /agents/:id/eval-runs`, `GET /eval-runs/:id`, `GET /eval/dashboard`, `POST /eval/run-all`, `POST /eval-runs/:id/promote` | all API ACs |
| `constants.ts` | limits (50 cases, 200 KB, 30 min stale) | NFR |

Register in `modules/index.ts`; wire repository through the container like other modules (server-onion-architecture skill). Linked skills: reuse what `run-executor` does to resolve agent skill bodies (extract a small shared helper if it is private).

## 4. Curated dataset + seed (AC-38)

`fixtures/curated-cases.ts` — 8 cases on small realistic diffs (TypeScript):
1. `stripe-key-leak` must_find CRITICAL security · 2. `ssrf-webhook` must_find · 3. `sql-string-concat` must_find · 4. `missing-retry-after` must_find WARNING bug · 5. `jwt-none-alg` must_find · 6. `path-traversal-download` must_find · 7. `clean-refactor-no-flags` must_not_flag on the refactored lines · 8. `env-var-default-not-secret` must_not_flag (looks like a secret, is a public placeholder).
`server/scripts/seed-evals.ts` + `"db:seed:evals"` script — idempotent by case name.

## 5. Client (design 1–6; client-ui-architecture skill)

| Where | What | AC |
|---|---|---|
| `lib/hooks/evals.ts` | TanStack Query hooks: cases, runs (poll while running), run detail, dashboard, mutations | — |
| `FindingCard` | `Turn into eval case` button (FlaskConical icon), disabled until accepted/dismissed; opens `EvalCaseModal` with preview | 1–4, 7 |
| `components/eval/EvalCaseModal` (shared) | design 6: name, Input tabs Diff / Files (expectation list) / PR meta (source), Expected output JSON with `valid JSON` badge + `Finding skeleton`, last-run strip, Draft/Confirm for must_not_flag, Cancel / Run case / Save | 3–5, 12 |
| `AgentEditor/_components/EvalsTab` | design 5: 4 metric cards (recall, precision, citation accuracy, traces passed) with deltas, "View full dashboard →", `Eval cases  X / Y passing`, `Run all evals`, case rows with status icon, chip, ▶ ✎ 🗑 | 10–13, 23 |
| sidebar (`vendor/ui/nav.ts`, `app-shell/helpers.ts`) | `Eval Dashboard` under Skills Lab (gauge icon) | 28 |
| `app/eval/page.tsx` + `_components/EvalDashboardView` | design 2: agent rows with sparkline + 3 metrics, `Run all agents`, recent runs table | 29, 30 |
| `app/eval/agents/[id]/page.tsx` + `_components/AgentEvalView` | design 3: header, agent switcher, `Run eval`, alert banner, 3 metric cards + sparkline, SVG metric trend (dataset-change markers), recent runs table with checkboxes, `Compare` | 31, 32, 35, 36 |
| `_components/CompareRunsModal` | design 4: 4 cards old → new + delta, system prompt line diff (simple LCS), model/skills differences, dataset warning, `Close` / `Promote vB` | 33, 34, 37 |
| `messages/en/eval.json` (+ other locales present in the repo) | all strings | 41 |

Charts are hand-written SVG (no new dependency). Colors: recall blue, precision green, citation orange (design).

## 6. Tests and `pnpm verify:l06` (AC-40)

| Test | Kind |
|---|---|
| `modules/evals/scoring.test.ts` — must_find match by file+overlap, boundary lines, path normalization, must_not_flag → FP and lowers precision, null denominators, aggregate | unit |
| `modules/evals/no-llm.test.ts` — scoring with an LLM stub that throws; also asserts `scoring.ts` imports nothing from llm/adapters | unit |
| `modules/evals/snapshot.test.ts` — runner with a fake repository + stub LLM: edit/delete/add a case after start → run results unchanged; dataset version stable/changes | unit |
| `modules/evals/case-draft.test.ts` — accepted → must_find, dismissed → draft must_not_flag, missing file → 422 | unit |
| `test/contracts-sync.test.ts` — server vs client `eval-pipeline.ts` identical after stripping `.js` | unit |
| `modules/evals/evals.it.test.ts` — testcontainers Postgres: migrations apply, create case → start run (stub LLM) → GET run; skipped without Docker | integration |
| client: `EvalsTab.test.tsx`, `EvalCaseModal.test.tsx`, `CompareRunsModal.test.tsx` | unit (jsdom) |

`server/package.json`: `"verify:l06": "vitest run src/modules/evals test/contracts-sync.test.ts && tsc --noEmit -p tsconfig.json && node -e \"require('fs').accessSync('../specs/eval-pipeline.md')\""` (exact form fixed during implementation; described in the PR).

## 7. Sensitivity test (AC-39) — needs a real model

Run on Lidiia's machine (cloud has no model key): seed → run Security Reviewer (baseline) → edit prompt (adds "also flag unused imports as suggestions") → run → deliberately bad prompt ("Only report style nits; never report security issues") → run. Record the 3 runs (metrics, cost, model, prompt version, dataset version) + compare screenshot in `docs/evals/sensitivity-test.md`. Expected: bad prompt → recall drops sharply.

## 8. Order of work and done criteria

1. Schema + migration + contracts → 2. scoring/dataset (tests first) → 3. repository/service/runner/routes → 4. seed → 5. client hooks + Evals tab + modal + finding button → 6. dashboard + detail + compare → 7. verify:l06, typecheck + unit tests in server and client → 8. screenshots in cloud with seeded fake runs → 9. `/pr-self-review` → `docs/self-review/` → PR into `lesson-6-lab/evals-start` → 10. sensitivity test + video steps for Lidiia.

Definition of done: typecheck + unit tests green in server and client, `pnpm verify:l06` green, migration applies from zero, UI matches designs 1–5 (6 as the case modal).

## Risks

- `pnpm db:generate` may want to recreate the template tables if the drizzle snapshot is out of sync → check generated SQL, hand-fix only the new file.
- LLM cost per run: 8 small cases ≈ 8 calls; DeepSeek ≈ $0.001–0.01 per run.
- Promote changes the agent; guarded by a confirm dialog.
