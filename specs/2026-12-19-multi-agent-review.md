# Spec: Multi-Agent Review   |   Spec ID: SPEC-2026-12-19-multi-agent-review   |   Status: approved
Supersedes: none

> Modules touched: `server` (trigger, grouping, read API, estimates), `client` (PR-page picker,
> Multi-Agent Review page), shared contracts (vendored twice: server + client). `reviewer-core`
> is **not** expected to change. `e2e` gets one optional happy-path flow.
> Worktree **A** of a two-worktree fan-out (B = Export to CI). See *Shared files & merge order*.
>
> Every point marked **"Decided Q — user accepted the default (2026-12-19)n"** is a recommended default chosen so the
> spec is complete; the matching question is listed under *Open questions*.

## Problem & why

Today a reviewer can run **one** agent or **all enabled** agents on a PR from the PR page. The
runs land in the PR's run history as unrelated rows: there is no notion of "these N runs were
one comparison", no way to pick an arbitrary subset, no idea of cost/time before pressing the
button, and no view that puts agents side by side. When two agents flag the same lines the user
sees duplicates; when one agent flags something the others missed, the disagreement is invisible.

Half of the mechanics already exist and are reused, not rebuilt:

- the review trigger and background executor already accept several agents per request, prepare
  the diff + intent **once**, and isolate per-agent failures;
- every agent run already has its own live event stream (with replay buffer), its own persisted
  single-document trace, and the PR page already has a Run Trace drawer (configuration, stats,
  prompt assembly, raw output + copy, live log);
- a `multi_agent_runs` table and `MultiAgentRun` / `AgentColumn` / `Conflict` contract shapes
  exist as unused placeholders.

Verified gaps this spec closes (the instructor's text assumes some of these exist — they do not):

1. The executor runs agents **sequentially**, not in parallel. A "parallel fan-out" estimate and
   live parallel lanes are only honest if agents actually run concurrently.
2. Nothing writes or reads `multi_agent_runs`, and agent runs have no link to it.
3. There is **no** cross-agent finding-matching rule in the code; it must be defined here.
4. There is no pre-run time/cost estimate anywhere in the product.
5. There is no eval-case endpoint and no Memory ("Learn") feature.

Why now: Per-Agent Stats (homework) and Export to CI (worktree B) both need findings that stay
attributed to an agent and runs that are grouped into one comparison. This feature produces that
data and the comparison UI with the smallest possible new surface.

## Goals / Non-goals

- Goal: Replace the PR page's "one or all" Run Review menu with a multi-select **"Pick agents to
  run"** picker that sends the chosen set in one request.
- Goal: A **Multi-Agent Review** page with a **Configure run** step (PR, agent checkboxes with
  historical time/cost hints, pre-run total estimate, "Run multi-agent review (N)").
- Goal: Group the agent runs started together into one persisted **multi-agent run** and expose
  it through a read API.
- Goal: Make agents in one request execute **concurrently** after the shared pre-work
  (Decided Q1 — user accepted the default (2026-12-19)).
- Goal: Deterministic, LLM-free **cross-agent grouping** of findings by code location, rendered as
  **"Where agents disagree"** with per-agent verdicts (incl. "did not flag") and a
  **"Show only conflicts"** toggle.
- Goal: Results in two switchable modes — **Columns** (live per-agent lanes, status + cost in the
  header, "View trace") and **Tabs + detail** (full finding cards with confidence, suggested fix,
  Accept / Dismiss, Learn and Turn-into-eval-case hooks).
- Goal: **Reuse** the existing Run Trace drawer (not a fork) for every agent's logs and trace from
  the Multi-Agent Review page.
- Goal: Keep finding → agent → run attribution intact in the data for Per-Agent Stats and for
  worktree B's CI ingest.

**Simplicity guardrails (instructor requirement — these are scope rules, not suggestions):**

- One trigger path: the existing review trigger is extended with a list of agent ids; no second
  "multi-agent run" trigger endpoint (Decided Q2 — user accepted the default (2026-12-19)).
- One new link (agent run → multi-agent run). Multi-run totals, status, and groups are **computed
  on read** from existing rows; nothing derived is stored.
- Grouping is a pure deterministic function over persisted findings — no LLM, no embeddings, no
  stored groups.
- Estimates are simple averages over an agent's recent completed runs — no diff-size modelling.
- Live status reuses the existing per-run event streams and the existing drawer; no new streaming
  channel.

- Non-goal: The **Compose Review** drawer (curating findings before publishing to GitHub). It is a
  different feature.
- Non-goal: Anything under `ci/`, `agent-runner/`, the CI Runs page, or the agent CI tab
  (worktree B).
- Non-goal: A working **Learn** action (no Memory feature exists). Shown as a disabled hook only
  (Decided Q3 — user accepted the default (2026-12-19)).
- Non-goal: A working **Turn into eval case** action (no eval-case API exists). Disabled hook only
  (Decided Q3 — user accepted the default (2026-12-19)).
- Non-goal: Per-Agent Stats page / aggregates (homework).
- Non-goal: Semantic or LLM-based deduplication, merging findings into one "consensus" finding, or
  auto-resolving disagreements.
- Non-goal: Diff-size-aware or token-based cost prediction; provider price tables.
- Non-goal: Deleting, renaming, or re-running a whole multi-agent run as a unit. (Individual agent
  runs keep their existing delete / rerun behaviour.)
- Non-goal: Git worktrees or process isolation per agent. The design's "fan-out via worktrees"
  phrase is dropped — agents run in-process, each with its own prompt context.
- Non-goal: Changing prompt assembly, the `groundFindings()` gate, untrusted-input wrapping, or any
  other reviewer-core invariant.
- Non-goal: Changing automatic (polling-triggered) reviews.

## User stories

- US-1: As a reviewer, I want to pick any subset of agents from the PR page and run them in one
  click, so that I am not limited to "one" or "all enabled".
- US-2: As a reviewer, I want a Configure-run page where I choose a PR and agents and see each
  agent's typical time and cost plus a total estimate before I run, so that I know what a
  comparison will cost.
- US-3: As a reviewer, I want the agents of one request to run in parallel and be grouped as one
  multi-agent run, so that I can come back to the comparison later and it finishes in roughly the
  time of the slowest agent.
- US-4: As a reviewer, I want a Columns view with one live lane per agent (status, duration, cost,
  score, findings), so that I can watch the fan-out and compare outputs side by side.
- US-5: As a reviewer, I want a Tabs view with full finding details and Accept / Dismiss, so that I
  can act on one agent's findings without leaving the comparison.
- US-6: As a reviewer, I want findings at the same code location grouped across agents, with each
  agent's verdict including "did not flag", and a toggle to show only disagreements, so that
  duplicates stop being noise and disagreements become visible.
- US-7: As a reviewer, I want to open any agent's logs and trace (live log, configuration, stats,
  prompt assembly, raw output with copy) from the Multi-Agent Review page, so that I can see why an
  agent said what it said.
- US-8: As a homework/CI consumer (Per-Agent Stats, worktree B), I want every finding to stay
  attributed to its agent and run, and every grouped run to carry its multi-run link, so that
  downstream aggregation needs no reverse engineering.

## Acceptance criteria (EARS)

### PR-page picker (US-1)

- AC-1: The PR page **shall** replace the "Run all / single agent" Run Review menu with a
  multi-select menu headed "Pick agents to run" that lists every agent in the workspace, with
  enabled agents pre-selected and disabled agents listed unselected with a "disabled" hint
  (Decided Q11 — user accepted the default (2026-12-19)).   _(observable: component test renders N agents, enabled ones
  checked, disabled ones unchecked with hint)_
- AC-2: The picker **shall** show, per agent, its historical duration hint (e.g. "~6s") from the
  estimates read API, or "no history" when the agent has no completed run.   _(observable:
  component test with mocked estimates)_
- AC-3: **WHILE** zero agents are selected in the picker, the system **shall** disable the run
  button and label it "Select an agent".   _(observable: component test)_
- AC-4: **WHILE** exactly one agent is selected, the run button **shall** read "Run <agent name>";
  **WHILE** two or more are selected it **shall** read "Run multi-agent review (N)".
  _(observable: component test for N=1 and N=3)_
- AC-5: **WHEN** the user confirms the picker, the client **shall** send exactly one review request
  carrying the selected agent ids and **shall** stream the status of every returned run on the PR
  page exactly as runs started today are streamed.   _(observable: component test asserts one
  request with `agentIds`; existing run-status UI shows each run)_
- AC-6: **WHEN** the review request returns a multi-agent run id and two or more agents were
  selected, the PR page **shall** show a "Compare in Multi-Agent Review" link to that run's results
  page, and **shall** stay on the PR page (Decided Q6 — user accepted the default (2026-12-19)).   _(observable: component
  test; link href contains the multi-run id)_
- AC-7: The picker **shall** keep today's merged/closed-PR warning and a "Configure agents…" entry
  that navigates to the Agents page.   _(observable: component test)_
- AC-8: **WHILE** a review request from the picker is in flight, the system **shall** disable the
  run button to prevent duplicate submissions.   _(observable: component test with pending
  mutation)_

### Configure run (US-2)

- AC-9: The sidebar **shall** contain a "Multi-Agent Review" item in the WORKSPACE section that
  opens the repo-scoped Multi-Agent Review page; **WHEN** no multi-agent run is specified in the
  URL, the page **shall** show the Configure run step.   _(observable: navigation test; active nav
  key highlights on that route)_
- AC-10: The Configure step **shall** offer a PR selector listing the active repository's open pull
  requests (merged/closed excluded).   _(observable: component test with mixed-status PR list)_
- AC-11: **WHILE** no PR is selected, the system **shall** replace the agent list with a "Pick a
  pull request first" empty state and disable the run button.   _(observable: component test)_
- AC-12: **WHEN** a PR is selected, the system **shall** list every agent as a checkbox card showing
  name, description, model, and its historical "duration · cost" hint (or "no history"), with a
  "Select all" / "Clear all" control.   _(observable: component test)_
- AC-13: **WHILE** at least one agent is selected, the system **shall** show a total estimate
  "≈ {T}s · ${C} · parallel fan-out", where T is the **maximum** of the selected agents' average
  durations and C is the **sum** of their average costs.   _(observable: unit test of the estimate
  formula; component test of the rendered line)_
- AC-14: **IF** one or more selected agents have no estimate, **THEN** the system **shall** compute
  T and C from the agents that do and append "· N without history"; **IF** none have an estimate,
  **THEN** it **shall** show "No estimate yet" instead of numbers.   _(observable: unit test)_
- AC-15: **WHEN** the user presses "Run multi-agent review (N)" (or "Run 1 agent"), the system
  **shall** send one review request with the selected agent ids and navigate to the results page of
  the returned multi-agent run.   _(observable: component test asserts request + navigation)_
- AC-16: **WHEN** a PR is selected that already has multi-agent runs, the Configure step **shall**
  list up to the 10 most recent (time, agent count) as links to their results pages
  (Decided Q10 — user accepted the default (2026-12-19)).   _(observable: component test with mocked list)_
- AC-17: **WHEN** the user presses "Configure run" on a results page, the system **shall** open the
  Configure step pre-filled with that run's PR and agents.   _(observable: component test)_

### Trigger, grouping into a multi-agent run, parallel execution (US-3)

- AC-18: **WHEN** a review request carries a list of agent ids, the server **shall** create exactly
  one multi-agent run for the PR, create one agent run per listed agent linked to it, and respond
  with the multi-agent run id and the per-agent run ids before any agent finishes.
  _(observable: integration test — rows exist and are linked; response returned while stub LLM is
  still blocked)_
- AC-19: **IF** the agent-id list is empty, has more than 8 entries, contains duplicates, or is
  combined with the single-agent or "all" form, **THEN** the server **shall** reject the request
  with HTTP 400 `invalid_run_request` and create no rows (Decided Q5 — user accepted the default (2026-12-19)).
  _(observable: route tests per case; row counts unchanged)_
- AC-20: **IF** any listed agent id does not exist in the caller's workspace, **THEN** the server
  **shall** respond HTTP 404 and create no multi-agent run and no agent runs.   _(observable:
  integration test — zero rows after the call)_
- AC-21: **WHEN** a review request uses the existing single-agent or "all" form, the server
  **shall** behave as today and **shall not** create a multi-agent run (the returned multi-agent
  run id is null).   _(observable: existing review route tests stay green; new assertion on null
  id)_
- AC-22: **WHEN** a review request resolves to two or more agents, the server **shall** load the
  diff and intent once and then execute all agents concurrently, so that total wall-clock time is
  bounded by the slowest agent plus shared pre-work rather than the sum of agents
  (Decided Q1 — user accepted the default (2026-12-19)).   _(observable: hermetic test — 3 agents with a stub LLM delaying
  500 ms each complete in < 1000 ms)_
- AC-23: **IF** one agent fails or is cancelled during a concurrent execution, **THEN** the server
  **shall** let the other agents run to completion and persist that agent's run as failed/cancelled
  with its reason.   _(observable: hermetic test — one stub throws, others persist `done`)_
- AC-24: **IF** the shared pre-work (diff load) fails, **THEN** the server **shall** mark every
  agent run of that request failed with the same reason.   _(observable: hermetic test)_
- AC-25: Each agent in a multi-agent run **shall** pass through the same prompt assembly, untrusted
  wrapping, and `groundFindings()` gate as a single-agent run, and **shall** persist its own run
  trace whose log contains only the shared pre-work events plus that agent's own events.
  _(observable: hermetic test — trace of agent A contains no event emitted by agent B)_

### Multi-agent run read API (US-3, US-4, US-8)

- AC-26: **WHEN** a client requests a multi-agent run by id, the server **shall** return the PR
  (id, number, title), run time, one column per linked agent run (agent id/name, provider, model,
  status, verdict, score, summary, duration, cost, error, findings), totals, and finding groups.
  _(observable: integration test against the contract shape)_
- AC-27: Columns **shall** be ordered by agent name (case-insensitive), then run id.
  _(observable: integration test)_
- AC-28: Totals **shall** be: agent count = number of columns; total duration = the maximum column
  duration; total cost = the sum of non-null column costs, or null when all are null.
  _(observable: unit test)_
- AC-29: Every finding in a column **shall** carry its own agent id and run id plus the full
  persisted finding fields (severity, category, title, file, start/end line, rationale, suggestion,
  confidence, kind, accepted/dismissed timestamps).   _(observable: contract test)_
- AC-30: **IF** the multi-agent run id does not exist or belongs to another workspace, **THEN** the
  server **shall** respond HTTP 404.   _(observable: route test)_
- AC-31: **WHEN** a client lists multi-agent runs for a PR, the server **shall** return at most 10,
  newest first, each with id, run time, and agent count.   _(observable: integration test)_

### Cross-agent grouping (US-6, US-8)

- AC-32: The server **shall** compute finding groups on read, deterministically and without any
  LLM call, by placing two findings in the same group when they are in the same file, their line
  ranges overlap after widening each by 3 lines, and they share a category or their normalized
  title-token Jaccard similarity is ≥ 0.3; grouping is transitive (Decided Q4 — user accepted the default (2026-12-19)).   _(observable: pure unit tests — same file+overlap+same category groups; same file,
  non-overlapping ranges do not; different file never groups)_
- AC-33: Grouping **shall** produce the same groups regardless of column order or finding insertion
  order.   _(observable: property-style unit test over shuffled inputs)_
- AC-34: Each group **shall** contain exactly one take per column whose status is done: the agent's
  most severe finding in the group (severity as verdict, finding id, a note of at most 140
  characters from that finding's rationale), or verdict "ignored" with no finding id and an empty
  note when the agent flagged nothing in the group.   _(observable: unit test)_
- AC-35: Columns whose status is running, failed, or cancelled **shall** be excluded from takes and
  from conflict evaluation.   _(observable: unit test — failed agent never appears as "did not
  flag")_
- AC-36: A group **shall** be marked a conflict when at least one take is "ignored" or the flagged
  takes have different severities.   _(observable: unit test)_
- AC-37: Groups **shall** be ordered by file path, then start line, then group title.
  _(observable: unit test)_

### Results page — shared header (US-3, US-4, US-5)

- AC-38: The results page **shall** be addressable by a URL containing the multi-agent run id and
  **shall** render the same run after a hard reload.   _(observable: e2e/component test with direct
  URL)_
- AC-39: The results header **shall** show the PR number and title, "N agents · parallel ·
  {total duration}s · ${total cost}", a Columns / Tabs switch (Columns by default), and a
  "Configure run" button.   _(observable: component test)_

### Columns mode (US-4, US-7)

- AC-40: Columns mode **shall** render one column per agent whose header shows agent name, a text
  status label (Queued, Running with elapsed seconds, Done, Failed, Cancelled), duration and cost
  once known, and the score once done.   _(observable: component test per status)_
- AC-41: **WHILE** any column is running, the page **shall** update that column's status from the
  run's existing live event stream and **shall** refetch the multi-agent run within 2 s after each
  run reaches a terminal state.   _(observable: component test with mocked SSE terminal event →
  refetch)_
- AC-42: **IF** a live event stream closes while its run is still running according to the server,
  **THEN** the page **shall** poll the multi-agent run every 5 s until every column is terminal.
  _(observable: component test with fake timers)_
- AC-43: Each column body **shall** list the agent's findings (severity icon, title, file:line) and
  its footer **shall** show "View trace" and the findings count; **IF** the column failed, **THEN**
  the body **shall** show the failure reason instead of findings.   _(observable: component test)_
- AC-44: **IF** there are more than 5 columns, **THEN** Columns mode **shall** scroll horizontally
  with a minimum column width of 220 px instead of shrinking columns.   _(observable: component
  test of layout style)_

### Tabs + detail mode (US-5, US-7)

- AC-45: Tabs mode **shall** render one tab per agent (name + score) and, for the selected agent, a
  summary card (score, summary, duration · cost, "View trace") followed by full finding cards
  showing severity, category, file:line, rationale, confidence, and suggested fix.
  _(observable: component test)_
- AC-46: **WHEN** the user presses Accept or Dismiss on a finding card, the system **shall** persist
  the action through the existing finding-action API so the same state appears on the PR page.
  _(observable: component test asserts the existing endpoint is called; PR page shows the state)_
- AC-47: Finding cards **shall** show "Learn" and "Turn into eval case" buttons in a disabled state
  with a tooltip explaining they arrive with Memory / Evals (Decided Q3 — user accepted the default (2026-12-19)).
  _(observable: component test — buttons present, disabled, tooltip text)_

### Logs & trace from the Multi-Agent page (US-7)

- AC-48: **WHEN** the user presses "View trace" in either mode, the system **shall** open the same
  Run Trace drawer the PR page uses, for that agent's run id, defaulting to the Live log tab while
  the run is running and to the Trace tab (Configuration, Stats, Prompt assembly, Raw output with
  Copy) once it is terminal.   _(observable: component test — drawer opens with run id; a single
  shared drawer implementation is imported by both pages)_
- AC-49: **WHILE** the drawer is open for a running agent, the user **shall** be able to switch
  between the Live log and Trace tabs, and the Live log **shall** include replayed events emitted
  before the drawer opened.   _(observable: component test with replayed SSE events)_

### "Where agents disagree" (US-6)

- AC-50: Below the results in both modes, the system **shall** render "Where agents disagree"
  listing each finding group with file:line, title, and one cell per take showing the agent name,
  the severity or "did not flag", and the note.   _(observable: component test)_
- AC-51: **WHEN** "Show only conflicts" is on, the system **shall** hide groups not marked as
  conflicts; the toggle **shall** default to off.   _(observable: component test)_
- AC-52: **IF** there are no groups to display, **THEN** the block **shall** show an empty message
  ("No findings to compare" or "No conflicts" when the toggle is on).   _(observable: component
  test)_
- AC-53: **WHERE** the multi-agent run has fewer than two done columns, the block **shall** show
  "Needs at least two completed agents to compare" instead of groups.   _(observable: component
  test)_

### Estimates (US-2)

- AC-54: **WHEN** the client requests run estimates, the server **shall** return, for every agent in
  the workspace, the sample size and the average duration and average non-null cost over that
  agent's last 5 locally-run agent runs with status done (any PR), or nulls when the sample is
  empty (Decided Q7 — user accepted the default (2026-12-19)).   _(observable: integration test with seeded runs
  incl. failed and CI-sourced runs that must be ignored)_
- AC-55: Computing estimates **shall not** make any LLM or GitHub call.   _(observable: hermetic
  test with LLM/GitHub mocks asserting zero calls)_

### Attribution & no regression (US-8)

- AC-56: The system **shall** keep every persisted finding attributable to exactly one agent and one
  agent run, and **shall** store the multi-agent link as a nullable attribute of the agent run that
  is null for runs not started via an agent-id list (including CI-ingested runs).
  _(observable: integration test; schema review)_
- AC-57: Runs started from a multi-agent request **shall** appear in the PR page's run history,
  timeline, and review accordion exactly like individually started runs.   _(observable: existing
  PR-page tests stay green; integration test lists them via the existing runs read)_

## Edge cases

- Empty diff / PR with zero changed files → agents behave as today (likely zero findings); groups
  empty → AC-52.
- All selected agents produce zero findings → columns show "0 findings", disagreement block shows
  "No findings to compare" → AC-43, AC-52.
- Only one agent selected → valid multi-agent run of one; disagreement block shows the
  "Needs at least two…" message → AC-18, AC-53.
- More than 8 agents selected / duplicate ids / mixed request forms → 400, nothing created →
  AC-19. The UI caps selection at 8 and explains why (same AC; UX).
- Agent id from another workspace or deleted between page load and Run → 404, nothing created →
  AC-20.
- Shared diff load fails (GitHub down, token missing) → all columns failed with same reason →
  AC-24.
- One agent's provider key missing / 429 quota / timeout → only that column failed, reason shown →
  AC-23, AC-43.
- Concurrency raises provider rate-limit pressure (several agents on one provider at once) → the
  affected agents fail in isolation → AC-23; accepted: no retry/back-off added.
- User cancels one agent mid-run (existing cancel) → that column Cancelled, excluded from takes →
  AC-35, AC-40.
- Server restart mid-run → existing boot reaper marks stale runs failed; page polling then shows
  Failed → AC-42 (reaper behaviour itself unchanged).
- Live stream drops / browser tab sleeps → polling fallback → AC-42.
- User navigates away and returns / hard reload → results page re-reads persisted state → AC-38.
- An agent run of the multi-run is deleted from PR run history → its column disappears on next read
  (it is no longer linked) → AC-26; accepted: totals shrink accordingly.
- The agent itself is deleted later (run's agent reference becomes null) → column labelled
  "Deleted agent" → AC-26; accepted: no historical name snapshot beyond what the run trace config
  holds.
- Agent renamed or edited after the run → column shows the current name; trace shows the version
  used → accepted: no handling.
- PR deleted → multi-agent runs cascade away; results URL → 404 → AC-30.
- Two multi-agent runs started on the same PR at the same time → two independent groups, both
  listed → AC-16, AC-31; accepted: no de-duplication or locking.
- Double-click on Run → button disabled while in flight → AC-8.
- Same agent flags two separate findings inside one group → only the most severe becomes the take →
  AC-34.
- A long finding spans many lines and transitively chains several nearby findings into one large
  group → accepted: deterministic transitive grouping is the defined behaviour (AC-32); revisit if
  noisy.
- Agents with no historical runs, or whose runs all have null cost (e.g. a provider that reports no
  price) → "no history" / partial estimate → AC-14, AC-54.
- Estimate drift (a big PR takes much longer than the average) → accepted: the estimate is labelled
  "≈" and is an average; no diff-size modelling (Non-goal).
- Very many findings (8 agents × 50 findings) → grouping stays within the read latency budget →
  Non-functional.
- Closed/merged PR on the PR page → picker still allowed with warning → AC-7; Configure page lists
  open PRs only → AC-10.
- No agents exist in the workspace → picker shows "No agents yet — create one" (existing),
  Configure shows an empty state linking to Agents → AC-12 (UX); accepted: no further handling.
- LLM output (titles, rationales, summaries) containing markup or instructions → rendered as plain
  text → *Untrusted inputs*.

## Non-functional

- **Performance**
  - Multi-agent run read (incl. grouping) p95 < 300 ms for 8 columns × 50 findings each on the
    local dev stack.
  - Estimates read p95 < 200 ms for 50 agents.
  - Review trigger with an agent-id list responds (rows created, ids returned) p95 < 500 ms,
    independent of agent execution time.
  - Column status reflects a terminal run state ≤ 2 s after the run's terminal event (AC-41);
    polling fallback interval 5 s (AC-42).
- **Cost guardrails**: at most 8 agents per request (AC-19); the existing per-route rate limit on
  the review trigger (10 requests / minute) stays unchanged and applies to agent-id requests.
- **Security**: every new read is workspace-scoped (cross-workspace id → 404, AC-30); request bodies
  are schema-validated at the route boundary; no new secrets; no new outbound calls.
- **Accessibility**: WCAG 2.1 AA for the new controls — picker and agent cards operable by keyboard
  (Space toggles, visible focus), the Columns/Tabs switch and "Show only conflicts" expose their
  on/off state to assistive tech, run status and severity are conveyed by text labels, not colour
  alone (AC-40, AC-50).
- **i18n**: all new user-facing strings come from message files (no hard-coded English in
  components), consistent with the client's existing convention.

## Cross-module interactions

Modules: **client** (PR-page picker, Multi-Agent Review page, reused Run Trace drawer and live log)
↔ **server** (review trigger, executor, multi-agent run read + grouping, estimates) ↔ **Postgres**
(agent runs, multi-agent runs, reviews, findings, run traces) ↔ **LLM providers / GitHub** (via the
unchanged pipeline). **reviewer-core** is invoked per agent exactly as today and is not modified.

```mermaid
sequenceDiagram
  participant UI as Client (picker / Configure)
  participant API as Server review trigger
  participant EX as Background executor
  participant DB as Postgres
  participant RC as reviewer-core (per agent)
  UI->>API: start review {agentIds[]}
  API->>DB: create multi-agent run + N linked agent runs
  API-->>UI: {multi_agent_run_id, runs[]}
  UI->>UI: navigate to results (Configure) / show link (PR page)
  API-)EX: execute (fire-and-forget)
  EX->>EX: load diff + intent once
  par each agent concurrently
    EX->>RC: review (own prompt context, grounding gate)
    RC-->>EX: kept findings, trace
    EX->>DB: persist review, findings, agent run, trace
  end
  UI->>API: SSE per run (existing, replay-first)
  UI->>API: read multi-agent run (on terminal events / poll)
  API->>DB: read columns + findings
  API->>API: compute totals + groups (pure, no LLM)
  API-->>UI: MultiAgentRun
```

**Failure contract**

- Validation failure → 400/404 before any row is created (AC-19, AC-20).
- Shared pre-work failure → all agent runs failed with the reason (AC-24).
- Per-agent failure/cancel → only that agent run failed/cancelled; others continue (AC-23).
- Read of an unknown/foreign multi-run → 404 (AC-30).
- SSE loss → client polling fallback (AC-42); the server remains the source of truth.

**Worktree B (Export to CI) dependency**: B's CI ingest reads finding attribution. A guarantees
(AC-56): findings stay attributed to exactly one agent and one agent run via their review; agent
runs gain a nullable multi-agent link which B's CI-ingested runs leave null. A does not change the
meaning of any existing agent-run or review field (Decided Q8 — user accepted the default (2026-12-19)).

### Shared files & merge order (worktree A ↔ B)

| Shared file / contract | Who may change it | Rule |
|---|---|---|
| `server/src/vendor/shared/contracts/*` **and** the client mirror `client/src/vendor/shared/contracts/*` | A: `RunRequest` (+ agent ids), review-run response (+ multi-agent run id), `MultiAgentRun` / `AgentColumn` / `AgentColumnFinding` / `Conflict` / `ConflictTake`, new run-estimate and multi-run-list shapes. B: only its own CI/export symbols. | Neither worktree edits the other's symbols. Every change lands in **both** copies in the same commit (the client copy differs only by having no `.js` import extensions; new contract files must also be re-exported from the client barrel). |
| `server/src/modules/index.ts` (module registry) | A and B | Append-only: one import + one entry each; never reorder or edit existing entries. |
| `client/src/vendor/ui/nav.ts` (sidebar + shortcuts) | A and B | Append-only. A adds "Multi-Agent Review" in WORKSPACE (shortcut `g m`, Decided Q9 — user accepted the default (2026-12-19)); B must use a different shortcut letter. |
| `server/src/db/schema/runs.ts` + migrations folder (incl. drizzle meta journal/snapshots) | A (agent-run → multi-run link); B (any CI columns) | A merges first; B regenerates its migration **after** rebasing on A so migration numbers and snapshots do not collide. Never hand-merge generated snapshot JSON. |
| Client message files (`client/messages/en/*.json`) | A adds its own namespace file; B its own | No edits to the other's namespace; if a namespace registry exists, append-only. |
| Run Trace drawer (currently under the PR page) | A | A may relocate it so both pages import one implementation; B must not fork it. |

**Merge order**: **A merges first**, then B rebases on A, regenerates any migration, re-runs the
verification below, and merges.

**Verification before each merge** (run in the merging worktree):

```bash
cd server        && pnpm typecheck
cd server        && pnpm exec vitest run --exclude '**/*.it.test.ts'
cd server        && pnpm exec vitest run .it.test
cd client        && pnpm typecheck
cd client        && pnpm test
cd reviewer-core && npm run typecheck   # must stay green; A does not modify it
./scripts/e2e.sh                        # if the optional multi-agent flow is added
```

**Local isolation** (A must not share a database or ports with B; Decided Q9 — user accepted the default (2026-12-19)): A runs with its own database (e.g. `DATABASE_URL=.../devdigest_a` — the dev script
reuses the single fixed-name Postgres container, so a separate *database* is required, not just a
separate container), its own `API_PORT=3101` / `WEB_PORT=3100` with `NEXT_PUBLIC_API_BASE`
pointing at 3101 (the API's CORS origin follows `WEB_PORT`), and its own `DEVDIGEST_CLONE_DIR` so
clone resyncs in one worktree cannot reset the other's working trees. B picks different values.

## Contracts

Shapes only; "→" = server to client, "←" = client to server. Optional = may be absent; nullable =
present but may be null.

**Review trigger request (extended, ←)** — exactly one form:

- `{ agentId: string }` (existing) | `{ all: true }` (existing) | `{ agentIds: string[] }` (new;
  1–8 unique agent ids).

**Review trigger response (extended, →)**

- `pr_id: string`, `runs: { run_id, agent_id, agent_name }[]` (existing), `reviews: []` (existing),
  `multi_agent_run_id: string | null` (new; non-null only for the `agentIds` form).

**Run estimates (new, →)** — one entry per workspace agent:

- `estimates: { agent_id: string, sample_size: integer, avg_duration_ms: integer | null,
  avg_cost_usd: number | null }[]`

**Multi-agent run list for a PR (new, →)** — max 10, newest first:

- `{ id: string, ran_at: string (ISO), agent_count: integer }[]`

**MultiAgentRun (amended existing shape, →)**

- `id`, `pr_id`, `pr_number` (nullish), `pr_title` (new, nullish), `ran_at`, `agent_count`,
  `total_duration_ms` (= max column duration), `total_cost_usd` (nullable),
  `columns: AgentColumn[]`, `conflicts: Conflict[]` (holds **all** finding groups; each flagged
  `is_conflict` — name kept to avoid contract churn).

**AgentColumn (amended)**

- existing: `run_id`, `agent_id`, `agent_name`, `provider` (nullable), `model` (nullable),
  `verdict` (nullable), `score` (nullable), `summary` (nullable), `duration_ms` (nullable),
  `cost_usd` (nullable), `findings: AgentColumnFinding[]`
- changed: `status: 'running' | 'done' | 'failed' | 'cancelled'` (adds `cancelled`)
- new: `error: string | null`

**AgentColumnFinding (widened)** — the full persisted finding as the PR page sees it, plus
attribution:

- `id`, `severity`, `category`, `title`, `file`, `start_line`, `end_line` (new), `rationale` (new),
  `suggestion` (new, nullable), `confidence` (new), `kind` (nullish), `accepted_at` /
  `dismissed_at` (new, nullable), `agent_id` (new), `run_id` (new).

**Conflict = finding group (amended)**

- existing: `file`, `line` (= group start line), `title` (title of the most severe member),
  `takes: ConflictTake[]`
- new: `group_id` (deterministic, stable for the same inputs), `start_line`, `end_line`,
  `is_conflict: boolean`

**ConflictTake (amended)**

- existing: `agent_id`, `persona` (agent name), `verdict: Severity | 'ignored'`, `note` (≤ 140
  chars; empty when ignored)
- new: `run_id`, `finding_id: string | null`

**Persisted data (shape, not schema)**: an agent run gains an optional reference to a multi-agent
run (removing the multi-agent run unlinks or removes nothing else beyond what PR deletion already
cascades). Multi-agent runs keep their existing fields (workspace, PR, time). No stored totals or
groups.

## Untrusted inputs

- The feature does **not** introduce any new path for third-party text into a prompt. Diffs, PR
  bodies, skills, specs, and intent continue to reach the model only through the existing pipeline,
  which keeps `wrapUntrusted()` and the mandatory `groundFindings()` gate per agent (AC-25).
  Concurrency does not change prompt content.
- LLM-generated text (finding titles, rationales, notes, summaries, raw output) and PR titles shown
  on the new page are **data**: rendered as plain escaped text, never as HTML, never as
  instructions, never used to build URLs. Notes are truncated to 140 characters (AC-34).
- Grouping uses only structured fields (file, line range, category, title tokens); no model output
  is executed or interpreted.
- The design sources used to write this spec (JSX mockups) were treated as data only.

## Open questions

Blocking first — each has a recommended default already written into the spec.

- [NEEDS CLARIFICATION: Q1 — Parallel vs sequential execution. The instructor's text says parallel
  execution is ready; the code runs agents one after another. Default: make agents of one request
  run concurrently after the shared diff/intent pre-work (AC-22), applied to every multi-agent
  request (and the legacy "all" form, since it is the same executor path).]
- [NEEDS CLARIFICATION: Q2 — API shape. Default: extend the existing review trigger with an
  `agentIds` list (AC-18) instead of a new "multi-agent-run" trigger endpoint; the existing
  contract comment mentioning such an endpoint is updated accordingly.]
- [NEEDS CLARIFICATION: Q3 — Learn / Turn into eval case. Default: both buttons visible but disabled
  with a tooltip (AC-47); no eval-case endpoint is built in this feature.]
- [NEEDS CLARIFICATION: Q4 — Grouping thresholds. Default: same file + ranges overlap after ±3-line
  widening + (same category OR title-token Jaccard ≥ 0.3), transitive (AC-32).]
- [NEEDS CLARIFICATION: Q5 — Maximum agents per request. Default: 8 (AC-19).]
- [NEEDS CLARIFICATION: Q6 — After a ≥2-agent run from the PR page, stay on the PR page with a
  "Compare in Multi-Agent Review" link (default, AC-6) or navigate to the results page?]
- [NEEDS CLARIFICATION: Q7 — Estimate window. Default: average of the agent's last 5 completed local
  runs on any PR (AC-54).]
- [NEEDS CLARIFICATION: Q8 — Attribution contract for worktree B. Default: no new finding-level
  column; attribution comes from the finding's review (agent + run), exposed as `agent_id` /
  `run_id` on API findings; agent runs get a nullable multi-agent link. Needs confirmation from B.]
- [NEEDS CLARIFICATION: Q9 — Isolation & nav values. Default: A uses database `devdigest_a`,
  API 3101 / web 3100, its own clone dir, nav shortcut `g m`.]
- [NEEDS CLARIFICATION: Q10 — Recent multi-agent runs on the Configure step. Default: show up to 10
  for the selected PR (AC-16); alternative is "latest only" or none.]
- [NEEDS CLARIFICATION: Q11 — Disabled agents in the picker. Default: listed, unselected, still
  selectable (preserves today's ability to run a disabled agent) (AC-1).]
