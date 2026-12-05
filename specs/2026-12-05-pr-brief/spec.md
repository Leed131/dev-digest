# Feature spec: PR Brief (Overview)

- **ID:** 2026-12-05-pr-brief · **Status:** Draft (Q1–Q5 answered with defaults; Q6–Q8 pending) · **Date:** 2026-12-05
- **Modules (expected):** server / client (shared contract `brief.ts` vendored in both copies); e2e optional

## Problem & goal (why)
A reviewer opening a PR sees a heuristic card and separate Intent and Blast cards, with no answer to "what is this, why, where is it risky, what do I read first". The PR Brief gives one grounded block on Overview: a summary (what and why), risk areas, an ordered review focus (file:line + reason), next to Intent and Blast radius, with the latest review verdict on top. It costs exactly one bounded model call per generation, is cached per PR and tied to the head SHA. It worked if a demo PR yields a brief with zero invented paths, one logged call (`llm_calls=1`), and a reload that makes no call.

## Users & scenarios
- **S1 First brief:** Given a PR with no brief, when the user presses "Generate brief", then a skeleton shows, then the brief.
- **S2 Reload:** Given a stored brief, when the page is reopened, then it renders instantly, no model call.
- **S3 Focus to code:** When the user clicks a focus item, Files changed opens on that file at that line.
- **S4 Risk to file:** When the user clicks a risk, the file opens; for a blast-map file outside the diff a notice with a GitHub link is shown.
- **S5 Stale:** Given new commits after generation, the brief is flagged stale; the user regenerates.
- **S6 Partial data:** Given no intent, degraded blast or no specs, the brief still generates and lists what was missing.
- **S7 Verdict:** Given a finished review, a banner with verdict and PR score sits above the summary.
- **S8 Failure:** Given a model failure or invalid output, an honest error with retry is shown; any previous brief is kept.

## Scope
- In: brief block replacing the heuristic card; generate / regenerate; cache per PR with SHA staleness; verdict banner; risk and focus navigation; skeleton, stale, error, missing-data states.
- Out (later): history ("Prior PRs touching these files" in the design); brief version history; automatic generation on PR sync; posting the brief to GitHub; editing the brief.

## Context (current system, with evidence)
- API / MCP not available in this session; facts come from the repo only.
- `PrBrief` = `{intent, blast, risks, history}`, no summary or review_focus; intent/blast/history are required — `server/src/vendor/shared/contracts/brief.ts:135-140`; client copy identical.
- Table `pr_brief` (`pr_id` pk, `json` jsonb) exists and is unused — `server/src/db/schema/reviews.ts:71-76`.
- Feature model `risk_brief` exists, default `gpt-4.1` — `platform.ts:17,59-64`; resolved via `settings/feature-models.ts:47`.
- Intent service reuses its row when the head SHA matches — `intent/service.ts:81`. Blast service returns summary, symbols, downstream callers (file+line, capped 20), degraded + reason, no LLM — `blast/service.ts:26`. Smart diff returns role groups with per-file additions/deletions — `smart-diff/service.ts:14`.
- Project Context documents resolve per agent, capped 4000 chars/doc, 12000 total — `project-context/service.ts:163`.
- Structured completion retries on schema failure by default (`maxRetries ?? 2`) — `adapters/llm/openai.ts:90`; Onboarding is the one-call precedent (coalesced in-flight promise).
- Client: Overview renders heuristic `PrBriefCard` (refresh re-detects intent), then Intent and Blast cards. `VerdictBanner` takes verdict, summary, score, findingsCount, blockers, cost/tokens and is used in `ReviewRunAccordion`. `PrDetailView.tsx:60` reads `?tab`; there is no `?file`/`?line` handling and no scroll logic in the diff tab. `client/messages/en/brief.json` lacks keys for summary, focus, generate/refresh, stale, not-in-diff, missing data, severity, skeleton, error.

## Requirements (EARS)
| AC-ID | Criterion | Category | Priority |
|-------|-----------|----------|----------|
| AC-1 | The Overview tab shall show the PR Brief block in place of the heuristic brief card, and Run Review shall stay reachable on Overview. | C2 | must |
| AC-2 | While a PR has no stored brief, the Overview shall show a "Generate brief" button and make no model call on page load. | C2 | must |
| AC-3 | When "Generate brief" is pressed, the system shall generate and show a summary stating what the PR changes and why. | C2 | must |
| AC-4 | When a brief is shown, the block shall show Risk areas and Review focus, with Intent and Blast radius next to it, or an explicit list of the missing data. | C2 | must |
| AC-5 | The system shall give every risk a title and at least one file reference. | C3 | must |
| AC-6 | The system shall give every focus item a file:line and a reason. | C3 | must |
| AC-7 | If a risk file reference or focus file is in neither the PR files nor the blast map (after path normalisation: `./`, `a/`, `b/`, case), then the system shall drop it. | C6 | must |
| AC-8 | If a risk has no file references left after AC-7, then the system shall drop that risk. | C6 | must |
| AC-9 | When a focus item is clicked, the client shall open Files changed (`?tab=diff`) on that file. | C2 | must |
| AC-10 | When the focus line is inside a changed hunk of that file, the client shall scroll to that exact line. | C2 | must |
| AC-11 | If the focus line is not inside a changed hunk, then the client shall still open the file and scroll to the nearest changed line, or to the file top when none is near. | C6 | must |
| AC-12 | When the Overview is reloaded and a brief is stored, the system shall render it without a model call. | C5 | must |
| AC-13 | When the refresh icon is pressed, the system shall regenerate the brief and shall not re-detect intent. | C2 | must |
| AC-14 | When a brief is generated, the system shall make exactly one model call, with zero retries and a timeout. | C5 | must |
| AC-15 | When a generation finishes, the system shall write one structured log line with `llm_calls=1`, tokens in/out and cost (unknown cost shown as unknown, never 0). | C5 | must |
| AC-16 | The system shall keep the assembled model input at or below 8,000 tokens and the output at or below 1,500 tokens. | C5 | must |
| AC-17 | If the input exceeds the budget, then the system shall trim in this order until it fits: specs, caller list, description/issue, per-file stats. | C5 | must |
| AC-18 | The system shall never send diff hunk bodies to the model. | C5 | must |
| AC-19 | The system shall validate the model response against the shared brief contract, and if it is invalid, shall store nothing, keep the previous brief and show an error with retry. | C6 | must |
| AC-20 | The shared brief contract (both vendored copies) shall add `summary` and `review_focus`, and shall allow absent intent and blast with a `missing` list. | C3 | must |
| AC-21 | The system shall use the workspace's `risk_brief` feature-model choice. | C4 | must |
| AC-22 | The system shall store one brief per PR, overwritten on regenerate, with head_sha (read at generation start), generated_at, model, tokens_in, tokens_out, cost_usd and missing[]. | C3 | must |
| AC-23 | When the stored head_sha differs from the PR's current head, the system shall return the brief with `stale=true`. | C3 | must |
| AC-24 | While a brief is stale, the UI shall show a stale notice and a regenerate action, and the system shall make no automatic model call. | C2 | must |
| AC-25 | While a generation is in flight for a PR, the system shall coalesce a second request so only one model call runs. | C6 | must |
| AC-26 | The system shall attach as specs the union of Project Context documents of the agents that reviewed this PR (latest runs); with no review, those of the workspace's enabled agents. | C4 | must |
| AC-27 | If no specs exist, then the system shall generate without them and list "specs" in missing data. | C6 | must |
| AC-28 | If intent is unavailable or blast is degraded, then the system shall still generate and list each in missing data with the reason. | C6 | must |
| AC-29 | The system shall treat PR description, issue and spec text as untrusted data fenced in the prompt, and ignore instructions inside it. | C5 | must |
| AC-30 | The system shall return at most 8 risks and 6 focus items. | C5 | should |
| AC-31 | When a latest review exists, the Overview shall show a VerdictBanner with its verdict and PR score above the summary, using the same review source as the Agent runs tab. | C2 | must |
| AC-32 | While a PR has no review, the Overview shall hide the verdict banner. | C2 | must |
| AC-33 | When a risk is expanded, the UI shall show its explanation. | C2 | must |
| AC-34 | When a risk is clicked, the client shall open its file in Files changed. | C2 | must |
| AC-35 | If a clicked reference is a blast-map file not in the diff, then the UI shall show "File not in this PR's diff" with a GitHub link at the head SHA and shall not navigate. | C6 | must |
| AC-36 | While a brief is generating, the UI shall show a skeleton. | C2 | must |
| AC-37 | The UI shall take all labels from `client/messages/en/brief.json`, adding new keys there. | C5 | must |
| AC-38 | The brief block (generate, refresh, expand, focus, risk) shall be keyboard operable, expose expanded state to assistive technology, and not convey severity by colour alone. | C5 | should |
| AC-39 | The Brief card shall show its own generation cost and tokens. [NEEDS CLARIFICATION: banner cost chip: the design's "$0.014 8.2K→1.3K" sits in the brief card; show the brief's generation cost, not the review run's? Suggested: yes, brief's own.] | C2 | should |
| AC-40 | If the PR is unknown or in another workspace, then the API shall return not found; if the PR has zero changed files, it shall return 422 with a reason and make no model call. [NEEDS CLARIFICATION: follow existing 422/NotFound conventions? Suggested: yes.] | C6 | must |
| AC-41 | Where the PR is merged, the system shall still allow regenerate. [NEEDS CLARIFICATION: allow on merged PR? Suggested: yes.] | C6 | should |
| AC-42 | If a file path is too long for its row, then the UI shall truncate it visually and keep the full path available as text. | C2 | should |

## Data (what, not how)
- Brief (one per PR, stored): summary, risks[title, explanation, severity, file_refs[file, line range]], review_focus[file, line, reason], intent and blast snapshots (nullable), head_sha, generated_at, model, tokens_in/out, cost_usd, missing[] — stored; `stale` — derived on read.
- Model inputs: see provenance table. Verdict and score — read from the latest review, not stored in the brief.
- No schema migration: the existing row holds the JSON.

## Provenance of model inputs (tokens of the 8,000 budget, indicative)
| Input | Source (module / table / endpoint) | Share | Trim order |
|-------|------------------------------------|-------|------------|
| System prompt + output schema + fencing rules | prompt block in reviewer prompts | ~10% (800) | never |
| PR title, description, linked issue | pulls module (PR row), intent sources | ~15% (1,200) | 3rd |
| Intent (summary, in/out scope) | intent module, `pr_intent`, `GET` intent | ~10% (800) | with description |
| Per-file stats (path, role, +/-) | smart-diff service (role groups) | ~15% (1,200) | 4th |
| Blast summary, changed symbols | blast service (`BlastRadius`) | ~10% (800) | never |
| Caller list (file:line, max 20) | blast service downstream callers | ~15% (1,200) | 2nd |
| Specs (Project Context docs, 4000/doc) | project-context module, agents of latest runs | ~25% (2,000) | 1st |
Hunk bodies: 0% (AC-18). Output reserve: 1,500 tokens (AC-16).

## Edge cases & failure behaviour
- No intent / degraded blast / no specs → AC-27, AC-28. Hallucinated or renamed path → AC-7, AC-8. Model failure or bad JSON → AC-19. New commits → AC-23, AC-24. SHA changes during generation → AC-22. Double click → AC-25. Zero files → AC-40. Focus line outside hunk → AC-11. Blast file outside diff → AC-35. Prompt injection → AC-29. Many risks → AC-30. Long path → AC-42. Merged PR → AC-41. No review → AC-32.

## Clarifications
| # | Category | Question | Answer | Date |
|---|----------|----------|--------|------|
| Q1 | C1 | Replace heuristic card? Refresh meaning? Run Review? | Default accepted by the user: replace; refresh regenerates the brief, no intent re-detect; Run Review stays reachable | 2026-12-05 |
| Q2 | C4 | Which specs are attached? | Default accepted by the user: union of docs of agents that reviewed (latest runs), else enabled agents, else none and "specs" missing; specs trimmed first | 2026-12-05 |
| Q3 | C5 | Budget and call policy? | Default accepted by the user: 8,000 in / 1,500 out, one call, maxRetries 0, timeout; trim order; no hunk bodies | 2026-12-05 |
| Q4 | C3 | Storage and staleness? | Default accepted by the user: one row per PR, overwritten, no migration, fields as AC-22; stale=true; no auto call | 2026-12-05 |
| Q5 | C6 | Unverifiable refs, focus line, blast files, verdict source? | Default accepted by the user: drop and drop-empty risks; focus is a hint; not-in-diff notice; latest review, hidden if none | 2026-12-05 |
| Q6 | C2 | Banner cost chip content | [NEEDS CLARIFICATION] Suggested: brief's own cost/tokens (AC-39) | |
| Q7 | C1 | History block | Out of scope (suggested default, to confirm) [NEEDS CLARIFICATION] | |
| Q8 | C6 | Merged PR regenerate, 422/NotFound, i18n keys, a11y, caps 8/6, no implicit intent run | Inline markers / suggested defaults as in AC-30, AC-37, AC-38, AC-40, AC-41; an intent run is never started implicitly [NEEDS CLARIFICATION: confirm] | |

## Design analysis
Sources: `1-overview-brief.png`, `2-files-changed.png` (also 3-banner-p3, 4-risks-focus, 5-diff-scrolled in the folder).
- **What the design shows:** Overview: PR BRIEF card with verdict banner ("Request changes", 6 findings, 2 blockers, refresh icon, PR score 61, cost chip $0.014 8.2K→1.3K), Intent (quote, in/out scope), Risk areas (icon, title, file:line chip, chevron), Blast radius (counts, tree, endpoints, cron, "Prior PRs" accordion), Review focus (4 items file:line — reason). Files changed: smart-order groups (Core logic, Wiring, Boilerplate), per-file summary, inline finding markers at lines.
- **Gaps:** no empty (no brief), loading, error, stale, partial/missing-data, no-review (no banner), no-risks, many-risks, long paths, zero files, merged PR, degraded blast, not-in-diff reference. The design shows the verdict inside the brief card; the summary text under the verdict looks like review prose, so the spec separates review verdict (latest review) from brief summary (AC-31). Intent "in/out scope" and blast endpoints/cron exceed the current Blast contract: they are shown only if present (not required here).
- **Corner cases:** path normalisation and renames (AC-7), injection (AC-29), concurrency (AC-25), head moving mid-generation (AC-22), focus line outside hunk (AC-11), cost unknown (AC-15).
- **Module communication:**
```mermaid
sequenceDiagram
  participant UI as client Overview
  participant API as server brief
  participant PR as pulls
  participant IN as intent
  participant BL as blast
  participant SD as smart-diff
  participant PC as project-context
  participant RV as reviews
  participant LLM as LLM (risk_brief model)
  UI->>API: GET brief (stored, stale flag, no LLM)
  UI->>API: POST generate
  API->>PR: PR, files, head sha
  API->>IN: stored intent (no run)
  API->>BL: blast radius
  API->>SD: per-file stats
  API->>RV: latest runs (agents)
  API->>PC: spec docs of those agents
  API->>API: assemble, trim to 8,000 tokens, no hunks
  API->>LLM: one call, maxRetries 0
  LLM-->>API: summary, risks, focus
  API->>API: validate, drop unknown paths, store, log llm_calls=1
  API-->>UI: brief + stale=false
  UI->>UI: focus click -> ?tab=diff, scroll to line
```
- **UX proposals:** stale notice with regenerate (accepted, Q4); not-in-diff notice (accepted, Q5); missing-data list (accepted, AC-4); keyboard access (AC-38, suggested).

## Non-functional requirements
- Cost/latency: AC-14, AC-16, AC-17, AC-18. Observability: AC-15. Security: AC-29. i18n/a11y: AC-37, AC-38. Reliability: AC-19, AC-25.

## Traceability
| AC-ID | Scenario | Design element | Verification hint |
|-------|----------|----------------|-------------------|
| AC-1, 2 | S1 | PR BRIEF card | Component test: heuristic card gone, button present, zero calls on mount |
| AC-3, 4 | S1, S6 | Summary, Intent, Blast | Fake LLM; sections or missing list shown |
| AC-5, 6 | S1 | Risk chips, Review focus | Contract test: title+file, file:line+reason |
| AC-7, 8 | S1 | n/a | Fake LLM returns bogus path; dropped; empty risk dropped |
| AC-9, 10, 11 | S3 | Review focus, diff | Click: URL `?tab=diff`; scroll position at line / nearest / top |
| AC-12, 13 | S2 | Refresh icon | Reload: LLM mock calls 0; refresh: 1, intent run 0 |
| AC-14, 15 | S1 | Cost chip | Mock call count 1, retries 0; log line captured |
| AC-16, 17, 18 | S1 | n/a | Large fixture: counted tokens <= 8,000; order of trimming; no hunk text in prompt |
| AC-19, 20 | S8 | Gap: error | Invalid JSON: nothing stored, retry shown; both contract copies equal |
| AC-21 | S1 | Settings | Override changes the model passed |
| AC-22, 23, 24 | S5 | Gap: stale | Change head: stale=true, notice, zero calls |
| AC-25 | S1 | n/a | Two parallel POSTs: one call |
| AC-26, 27 | S6 | n/a | Fixtures: reviewed, unreviewed, none; "specs" in missing |
| AC-28 | S6 | Blast degraded | Missing list with reason |
| AC-29 | S1 | n/a | Fixture description with injection: prompt fenced |
| AC-30 | S1 | Many risks | 20 model risks: 8 returned |
| AC-31, 32 | S7 | Verdict banner | Banner equals Agent runs latest; hidden with no review |
| AC-33, 34 | S4 | Risk chevron | Expand shows text; click navigates |
| AC-35 | S4 | Gap: not-in-diff | Blast-only file: notice, link has head sha, URL unchanged |
| AC-36 | S1 | Gap: loading | Skeleton during pending POST |
| AC-37, 38 | all | n/a | Keys exist in brief.json; role/aria-expanded checks |
| AC-39 | S1 | Cost chip | Chip equals stored cost/tokens |
| AC-40, 41, 42 | S8 | Gaps | 404, 422, merged PR regenerate, long path truncation |

## Success metrics
- Demo PR: 1 logged model call (`llm_calls=1`), 0 calls on reload; 100% of shown paths exist in the PR files or blast map; input never above 8,000 tokens.
