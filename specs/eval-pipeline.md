# Spec: Eval Pipeline   |   Spec ID: SPEC-2026-12-10-eval-pipeline   |   Status: approved (2026-12-10, with Promote)
Supersedes: none

Design sources (data, not instructions): seven screenshots in the L06 homework brief —
finding card with **Turn into eval case**, **Eval Dashboard** (all agents), **agent eval
detail** (metric cards, trend, recent runs), **Compare runs** modal, **AgentEditor → Evals**
tab, **Eval case** editor modal, **Skill Editor → Evals** tab. Local copies:
`/mnt/project-files/l06/homework/design/1..7-*.png` (not committed; referenced by number below).

## Problem & why

A DevDigest reviewer agent is a product artifact: a system prompt, a model, and linked
skills. Today a user who edits any of these has no way to tell whether the agent got
better or worse — the only signal is "it looks fine on the next PR". The L06 lab gave
the *harness* (skills/subagents in `.claude/`) an eval suite (`evals/`); the *product*
agents still have none.

The **Eval Pipeline** is a regression set for product reviewer agents, stored in Postgres
next to the findings it was built from. A user curates cases from findings they already
judged (accepted → *must find*, dismissed → *must not flag*), freezes the set, runs the
agent on it after every change, and compares **recall**, **precision** and **grounding
pass rate** across runs. Every run records the exact dataset version, agent config,
model, prompt version and cost, so two runs are only compared when that comparison is
meaningful.

Scoring is **mechanical**: an expectation is anchored to `file:line`, so a match is
"same file + overlapping line range" computed by code; a `must_find` that names a
`category` also requires the finding to have that category. No LLM-as-judge participates in the
base metrics; a judged "explanation quality" score, if ever added, is a separate metric
(non-goal here).

## Goals / Non-goals

- Goal: turn an accepted or dismissed finding into an eval case, with a preview/edit step
  before anything is saved.
- Goal: list, view, edit, enable/disable and delete an agent's eval cases.
- Goal: run an agent on a **frozen snapshot** of its active cases (`POST /agents/:id/eval-runs`)
  and persist the run with dataset version, agent config snapshot, model, prompt version,
  per-case results, tokens, duration and cost.
- Goal: score each run by code only — recall, precision, grounding pass rate, invalid
  citation count, cases passed.
- Goal: show the run history and compare any two runs of the same agent (metric deltas +
  system-prompt diff), warning when the dataset versions differ.
- Goal: an **Eval Dashboard** page in the left sidebar with every agent's latest metrics and
  the most recent runs across agents, plus a per-agent detail view (design 2, 3, 4).
- Goal: an **Evals** tab in AgentEditor (design 5).
- Goal: ship ≥ 8 curated cases for one reviewer agent, reproducible from the repo.
- Goal: a sensitivity test (baseline → modified prompt → deliberately bad prompt) whose
  metrics move predictably, recorded in `docs/`.
- Goal: `cd server && pnpm verify:l06` — a model-free check that the pipeline works.
- Non-goal: LLM-as-judge for explanation quality (may come later as a separate metric).
- Non-goal: skill-owned eval cases and the Skill Editor → Evals tab (design 7). The
  `owner_kind = 'skill'` value stays in the schema for later; this spec covers agents only.
- Non-goal: running evals in CI / GitHub Actions (the lab's `evals.yml` is separate).
- Non-goal: multiple trials per case (repeat runs, variance). One trial per case per run;
  the UI shows `trials = 1`.
- Non-goal (optional extras, decided after the core is done): manual **Case Editor** for a
  pasted diff (design 6 "New eval case"), trend tooltips with full metadata, `git push`
  command-hook gate, evals for an own L02 skill under `evals/skills/`.

## Definitions

- **Eval case** — one input diff + one or more **expectations**, owned by one agent.
- **Expectation** — `{ kind, file, start_line, end_line, severity?, category?, title? }`
  where `kind` is `must_find` (the agent must report a finding here) or `must_not_flag`
  (the agent must *not* report a finding here).
- **Match** — an agent finding *matches* an expectation iff the normalized file paths are
  equal **and** the line ranges overlap: `f.start_line <= e.end_line && e.start_line <= f.end_line`.
- **Grounded finding** — a finding that survives reviewer-core `groundFindings()` (its
  citation lies inside a diff hunk). A dropped finding is an **invalid citation**.
- **Dataset version** — a short content hash of the canonical JSON of the active cases
  (sorted by id; diff + expectations only). Same cases ⇒ same version; any edit ⇒ new version.
- **Prompt version** — the agent's `version` counter at run time (agent_versions row).

## Metrics (all computed by code)

Per run, over all cases in the snapshot, using **grounded** findings only:

| Metric | Formula | Empty case |
|---|---|---|
| recall | matched `must_find` / total `must_find` | `null` if no `must_find` |
| precision | TP / (TP + FP), TP = grounded findings matching ≥ 1 `must_find`, FP = grounded findings matching ≥ 1 `must_not_flag` | `null` if TP + FP = 0 |
| grounding pass rate | grounded findings / raw findings | `null` if 0 raw findings |
| invalid citations | raw − grounded | 0 |
| case pass | every `must_find` matched **and** no `must_not_flag` hit | — |
| pass count | passed cases / total cases (`17/20`) | — |

Findings that match no expectation are **unlabeled**: they count toward grounding but not
toward precision (see Limitations).

### Scoring limitations (must stay documented)

1. **Line drift** — expectations are pinned to the diff snapshot stored in the case, so
   drift inside a case cannot happen; but a case built from an old PR does not follow later
   code. A new case is needed when the code moves.
2. **Location ≠ meaning** — a finding on the right lines about a *different* problem still
   counts as a match. Recall can be over-stated. Found in the sensitivity test
   (2026-12-12): a "style reviewer" prompt *raised* recall 57% → 63% because "missing JSDoc"
   on the SSRF lines matched. Mitigation: a `must_find` with a `category` now also requires
   the finding's category to match. Same-category findings about another problem still
   match; `must_not_flag` stays location-only on purpose.
3. **Wide ranges** — a finding citing `1-500` overlaps everything. Mitigated by grounding
   (must lie in a hunk) but not eliminated.
4. **Unlabeled findings** are ignored by precision. A noisy agent that floods unlabeled
   lines is only punished if those lines are labeled `must_not_flag`. Precision is
   therefore "precision on labeled lines", not true precision.
5. **One trial** — LLM output is stochastic; a one-run delta of a few points can be noise.
6. **Path normalization** only strips `a/`, `b/`, `./` prefixes and leading slashes; renames
   are not followed.

## User stories

- US-1: As a reviewer-agent owner, I turn an **accepted** finding into a `must_find` case
  so the agent keeps catching it.
- US-2: As an owner, I turn a **dismissed** finding into a draft `must_not_flag` case and
  confirm it, so the agent stops raising that false positive.
- US-3: As an owner, I preview and edit the expectation (file, lines, kind) before saving,
  and can edit a saved case later.
- US-4: As an owner, I run my agent on the frozen case set after a prompt/model/skill change.
- US-5: As an owner, I see recall, precision, grounding pass rate, invalid citations, cases
  passed and cost for each run.
- US-6: As an owner, I open the run history and compare two runs (metrics + prompt diff).
- US-7: As an owner, I see the model, prompt version, dataset version and cost of every run.
- US-8: As a user, I open an Eval Dashboard from the sidebar and see all agents' latest
  eval status and the recent runs.
- US-9: As a course reviewer, I run `pnpm verify:l06` and get a green, model-free check.

## Acceptance criteria (EARS)

### Case creation from a finding (US-1, US-2, US-3)

- **AC-1** The FindingCard shall show a `Turn into eval case` action next to Accept /
  Dismiss / Learn / Reply (design 1).
- **AC-2** When the finding is neither accepted nor dismissed, the action shall be disabled
  with a tooltip explaining that the finding must be accepted or dismissed first.
- **AC-3** When the user clicks the action on an **accepted** finding, the client shall
  open a case preview prefilled with name (slug of the title), the diff of the finding's
  file, and one `must_find` expectation with the finding's file, start/end line, severity,
  category and title — and shall persist nothing yet.
- **AC-4** When the user clicks the action on a **dismissed** finding, the preview shall be
  prefilled with one `must_not_flag` expectation and marked **Draft**; the case is saved
  only when the user presses **Confirm**.
- **AC-5** The preview shall let the user edit name, expectation kind, file, start line,
  end line, and the expected-output JSON; while the JSON is invalid or fails the contract,
  the badge shall read `invalid JSON` and Save shall be disabled (design 6).
- **AC-6** When the user saves, the server shall store the case with the agent as owner,
  the source finding id, the diff snapshot, and the expectations, and return it.
- **AC-7** If a case already exists for the same source finding and agent, the server
  shall reject the create with HTTP 409 and the client shall offer to open the existing case.
- **AC-8** The server shall build the diff snapshot itself from the PR the finding belongs
  to (only that file's slice), not trust a diff sent by the client for finding-based cases.
- **AC-9** If the finding's file is no longer in the PR diff, the server shall return 422
  and nothing is saved.

### Case management (US-3)

- **AC-10** AgentEditor shall have an **Evals** tab (design 5) listing the agent's cases
  with name, status icon (passed / failed / never run, from the latest run), summary
  "expected N finding(s), got M", a severity · category chip (or `empty []` when all
  expectations are `must_not_flag`), and run / edit / delete actions.
- **AC-11** The Evals tab header shall show "X / Y passing" from the latest full run.
- **AC-12** When the user edits a saved case and saves, the server shall update it and the
  dataset version of the agent's active set shall change.
- **AC-13** When the user deletes a case, it shall be removed from future runs; past runs
  keep their snapshot unchanged.

### Running (US-4, US-7)

- **AC-14** `POST /agents/:id/eval-runs` shall create an eval run with status `running`,
  copy the agent's active cases into the run as a **snapshot**, record dataset version,
  agent config snapshot (provider, model, system prompt, strategy, linked skills with
  version), prompt version and model, and return `202` with the run.
- **AC-15** The run shall execute every snapshot case through the same reviewer-core
  review used for PR reviews (system prompt + linked skills + case diff), with the
  mandatory grounding gate, and without repo-intel, intent or project-context blocks.
- **AC-16** Editing, adding or deleting a case after the run started shall not change
  that run's cases, results or metrics.
- **AC-17** If the agent has no active cases, the server shall reject the run with 422.
- **AC-18** If a run for the same agent is already `running`, the server shall reject a new
  one with 409.
- **AC-19** If one case fails (provider error, invalid model JSON), the run shall record
  that case as `error` (counted as not passed, excluded from metrics denominators except
  pass count) and continue with the next case.
- **AC-20** If the provider key is missing, the run shall end `failed` with the error
  message and no metrics.
- **AC-21** When the run completes, it shall store per-case results (raw findings, grounded
  findings, dropped findings, matched expectations, pass, tokens, cost, duration) and the
  aggregate metrics, status `succeeded`, total cost, tokens and duration.
- **AC-22** The run row shall be readable via `GET /eval-runs/:id`, and the agent's history
  via `GET /agents/:id/eval-runs` (newest first).
- **AC-23** A per-case run (▶ on a case row) shall create an eval run of scope `case`
  with a one-case snapshot; scope `case` runs shall be shown on the case but excluded from
  history charts, dashboard metrics and comparisons.

### Scoring (US-5)

- **AC-24** The scorer shall be a pure function (snapshot cases + per-case findings in,
  metrics out) with no I/O and no LLM access.
- **AC-25** A grounded finding shall satisfy a `must_find` iff file paths are equal after
  normalization and the line ranges overlap (inclusive).
- **AC-26** A grounded finding matching a `must_not_flag` expectation shall count as a
  false positive, lower precision, and fail its case.
- **AC-27** Metrics shall follow the formulas in *Metrics*, returning `null` (shown as `—`)
  for an empty denominator rather than 0 or 1.

### Viewing and comparing (US-5, US-6, US-7, US-8)

- **AC-28** The left sidebar shall have an **Eval Dashboard** item under Skills Lab
  (design 2) that opens `/eval`.
- **AC-29** `/eval` shall list every agent that has ≥ 1 eval run or case: name, model chip,
  "Last run vN · date · P/T pass", a sparkline of recall over the last runs, and current
  RECALL / PREC / CITE (grounding) values; plus a "Recent eval runs · all agents" table
  (agent, date, prompt version, recall/precision/citation bars, pass count) (design 2).
- **AC-30** `Run all agents` shall start one full eval run for every agent with ≥ 1 active
  case and no running run, and report how many were started.
- **AC-31** `/eval/agents/:id` shall show the header (name, model, "Regression harness ·
  N runs on the K-case set"), agent switcher, `Run eval` button, an alert banner when the
  latest run is worse than the previous one on any metric, three metric cards with delta
  vs the previous comparable run and a sparkline, a metric trend chart, and a Recent runs
  table with checkboxes, prompt version, three bars, pass, cost (design 3).
- **AC-32** When the trend or the delta spans runs with different dataset versions, the UI
  shall mark the boundary and show a warning ("dataset changed — not directly comparable").
- **AC-33** When exactly two runs are selected, `Compare` shall open a modal "Compare runs ·
  vA → vB" with recall / precision / citation / cost cards (old → new, delta) and a
  line diff of the two system prompts from the runs' config snapshots (design 4).
- **AC-34** If the two runs have different dataset versions, the modal shall show the
  warning from AC-32 above the cards; if model or linked skills differ, it shall list those
  differences under the prompt diff.
- **AC-35** Every run row (history, dashboard, compare) shall expose model, prompt version,
  dataset version and cost (visible column or tooltip).
- **AC-36** While a run is `running`, the UI shall show it with a running state and refresh
  until it completes.
- **AC-37** `Promote vB` in the compare modal shall restore the agent's system prompt and
  model from run B's config snapshot (creating a new agent version) after a confirmation.

### Dataset, sensitivity, verification (US-9)

- **AC-38** The repo shall ship ≥ 8 curated cases (≥ 5 `must_find`, ≥ 2 `must_not_flag`,
  ≥ 1 case with no expectations of kind `must_find`) for one seeded reviewer agent,
  loadable by a seed command without a model.
- **AC-39** A sensitivity test (baseline prompt → modified prompt → deliberately bad prompt)
  shall be run with a real model and its three runs recorded in `docs/` with metrics;
  at least one metric shall change between baseline and the bad prompt.
- **AC-40** `cd server && pnpm verify:l06` shall run, without a model or network, tests that
  cover: scoring (must_find match by file + overlap, must_not_flag lowers precision, no LLM
  call), snapshot isolation (a case edited after start does not affect the run), server vs
  client eval contract copies identical, and — when Docker is available — migrations +
  eval routes.

### i18n / a11y

- **AC-41** Every new UI string shall come from next-intl messages (`eval.json` / agents).
- **AC-42** Metric bars and status icons shall carry text equivalents (percent text,
  `aria-label` passed/failed/never run); checkboxes in the runs table shall be keyboard
  operable.

## Edge cases

- Finding with `start_line > end_line` or 0 → server normalizes `end = max(start, end)`; lines < 1 rejected (AC-5 validation).
- Finding deleted after case creation → case keeps the snapshot; `source_finding_id` set null (FK on delete set null).
- Agent deleted → its cases and runs cascade-delete (accepted: no extra handling).
- Huge PR file slice (> 200 KB) → server rejects case creation with 422 (cost guard).
- Model returns zero findings → recall 0 if any `must_find`, precision `null`, case with only `must_not_flag` passes.
- Model returns a finding on a deleted file path not in the diff → dropped by grounding → invalid citation.
- Two expectations overlapping the same finding → one finding can satisfy several `must_find` (each counted once); counted once as TP.
- Same finding matches both a `must_find` and a `must_not_flag` → counts as TP **and** FP (case fails); user is warned in the editor when they save overlapping opposite expectations.
- Server restarts mid-run → run stays `running`; on startup, runs `running` for > 30 min are marked `failed` ("interrupted").
- Concurrent edits to a case while the run reads it → snapshot copied in one transaction before any LLM call (AC-16).
- Cost unknown (provider returns null) → run cost `null`, shown as `—`.
- Comparing a `case`-scope run → not selectable (AC-23).

## Non-functional

- **No LLM in scoring**: enforced by a test that runs the scorer with an LLM provider stub that throws if called (AC-24).
- **Cost guard**: max 50 cases per run; max 200 KB diff per case.
- **Performance**: `GET /eval` dashboard and `GET /agents/:id/eval-runs` respond < 300 ms with 100 runs (single query per list, no N+1).
- **Security**: case diffs and finding texts are untrusted; diff reaches the prompt only via reviewer-core `wrapUntrusted`; UI renders them as text (no HTML injection). Routes are workspace-scoped like other agent routes.
- **Reproducibility**: a run stores everything needed to explain it (cases snapshot, config snapshot, model, prompt version, dataset version) — no lookups into mutable tables when rendering history or comparisons.

## Cross-module interactions

```mermaid
sequenceDiagram
  participant UI as client (Evals tab / Dashboard)
  participant API as server eval module
  participant DB as Postgres
  participant RC as reviewer-core
  participant LLM as LLM provider
  UI->>API: POST /findings/:id/eval-case/preview
  API->>DB: finding + review + PR diff slice
  API-->>UI: draft case (not saved)
  UI->>API: POST /agents/:id/eval-cases (edited draft)
  API->>DB: insert eval_cases
  UI->>API: POST /agents/:id/eval-runs
  API->>DB: insert eval_runs (snapshot, config, dataset_version)
  API-->>UI: 202 running
  loop each snapshot case
    API->>RC: reviewPullRequest(system prompt, skills, case diff)
    RC->>LLM: completeStructured
    RC-->>API: findings + grounding dropped
    API->>API: score (pure)
    API->>DB: insert eval_run_results
  end
  API->>DB: update eval_runs metrics, status
  UI->>API: GET /agents/:id/eval-runs, GET /eval/dashboard
```

- **client ↔ server**: new eval contracts must exist identically in both vendored copies.
- **server ↔ reviewer-core**: reuses `reviewPullRequest` and its grounding gate; no change to reviewer-core is required.

## Contracts (shapes)

- **EvalExpectation**: `kind: 'must_find' | 'must_not_flag'`, `file`, `start_line`, `end_line`, `severity?`, `category?`, `title?`.
- **EvalCase** (API): `id, owner_kind, owner_id, name, status: 'draft' | 'active' | 'disabled', input_diff, expectations[], source_finding_id?, notes?, created_at, updated_at`.
- **EvalCaseInput**: `name, input_diff, expectations[], status?, source_finding_id?, notes?`.
- **EvalCaseDraft** (preview response): EvalCaseInput + `source` `{ finding_id, pr_number, review_id }`.
- **EvalRunConfig**: `provider, model, system_prompt, strategy, prompt_version, skills: [{ id, name, version }]`.
- **EvalMetrics**: `recall, precision, grounding_pass_rate (nullable numbers), invalid_citations, cases_passed, cases_total`.
- **EvalRunSummary**: `id, agent_id, scope: 'suite' | 'case', status: 'running' | 'succeeded' | 'failed', started_at, finished_at?, dataset_version, prompt_version, model, metrics, cost_usd?, tokens_in, tokens_out, duration_ms?, error?`.
- **EvalRunDetail**: EvalRunSummary + `config: EvalRunConfig`, `cases_snapshot: EvalCase[]`, `results: EvalCaseResult[]`.
- **EvalCaseResult**: `case_id, case_name, status: 'passed' | 'failed' | 'error', findings (grounded), dropped: [{ finding, reason }], matched: [{ expectation_index, finding_index }], false_positives: [...], cost_usd?, duration_ms, error?`.
- **EvalDashboard** (template shape, extended): per-agent rows (`agent_id, name, model, last_run: EvalRunSummary, recall_trend[]`) + `recent_runs: (EvalRunSummary & { agent_name })[]`.

Template contracts (`EvalCase`, `EvalRun`, `EvalPerTrace`, `EvalCaseInput`, `EvalRunRecord`,
`EvalDashboard`) are the starting point; fields are added, not renamed, where possible.

## Untrusted inputs

- Case diff (from a PR, authored by a third party) → reaches the LLM only through
  reviewer-core's untrusted wrapper; never interpreted by the server.
- Finding title / rationale (LLM output) → stored and rendered as plain text.
- Expected-output JSON typed by the user → validated by the Zod contract; unknown keys dropped.
- Compare modal prompt diff → plain-text rendering, no markdown/HTML.

## Open questions

1. **Base branch** — resolved: PR into `lesson-6-lab/evals-start`.
2. **Promote vB** (AC-37) — resolved: keep.
3. **Optional extras** (Case Editor for pasted diffs, trend tooltips, push hook, own-skill
   evals) — after the core is green.

## Self-check

- Every US maps to ≥ 1 AC: US-1 → AC-1..3, 6; US-2 → AC-4; US-3 → AC-5, 10, 12, 13; US-4 → AC-14..21;
  US-5 → AC-24..27, 31; US-6 → AC-33, 34; US-7 → AC-14, 35; US-8 → AC-28..30; US-9 → AC-38..40.
- Every edge case is covered by an AC or marked accepted.
- Scoring limitations recorded (required by the assignment).
