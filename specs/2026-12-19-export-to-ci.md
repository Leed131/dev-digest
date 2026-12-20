# Spec: Export to CI (GitHub Actions) + CI Runs   |   Spec ID: SPEC-2026-12-19-export-to-ci   |   Status: approved
Supersedes: none

> **Scope note — keep it small.** The instructor asked for a *very simple* first implementation:
> we ship the shortest end-to-end path (one agent → one repo → GitHub Actions → results visible
> in the studio) and iterate once we know what users actually need. Every "Default — pending
> answer Qn" below picks the simplest option that is still secure. Anything not needed for
> that path is a Non-goal.

## Problem & why

A DevDigest review agent (system prompt + skills + model + gate policy) only runs today when a
human clicks "Run Review" in the local studio. Teams want the same agent to review **every**
pull request automatically, inside the repository's own CI, and to be able to block merges on
its verdict — without hosting anything and without the studio being online.

The building blocks already exist but are not connected: a bundled CI runner that loads an
agent manifest, runs the review engine with the grounding gate, posts to GitHub and writes a
`devdigest-result.json`; shared contracts for the manifest, export input, installation, CI run
and result artifact; tables for installations and CI runs; GitHub commit/PR helpers; and UI
primitives for a wizard. What is missing is the **studio side**: turning an agent into a set of
files, delivering them to the repo through a reviewable PR, and bringing CI results back so the
user can see them. This feature closes that loop with the minimum moving parts.

The studio is local-first (localhost). GitHub Actions cannot reach it without a tunnel, so
results come back by the studio **pulling** them from GitHub, not by CI pushing to the studio
(Decided Q1 — user accepted the default (2026-12-19)).

## Goals / Non-goals

- Goal: From an agent's **CI tab**, "Add to CI" opens a 4-step **Export Wizard**
  (Target → Preview → Configure → Install).
- Goal: Generate a self-contained file set for GitHub Actions: agent manifest, the agent's
  skills, an empty memory file, the bundled runner, and an editable workflow file.
- Goal: Deliver the files as **one atomic commit on branch `devdigest/ci`** plus a PR against the
  repo's default branch — nothing is written to the default branch directly. A degraded
  **"Download as zip"** path exists for when the PR path is not possible.
- Goal: The generated workflow follows the lab's workflow-security rules (minimal token
  permissions, `pull_request` only, secrets only from Actions Secrets, external actions pinned to
  full commit SHAs, no marketplace review action).
- Goal: Bring finished CI runs back into the studio by **pulling** each run's result artifact
  through the GitHub API, verifying it, and recording it in the existing run model
  (`agent_runs`, `source = 'ci'`).
- Goal: A global **CI Runs** page listing ingested runs, and on the agent's CI tab: installations
  per repo (status + workflow version), the agent's CI run history, and the **"Fail CI on"**
  selector.
- Non-goal: **CircleCI, Jenkins, Generic CLI** generation. They appear on the Target step as
  disabled "Coming soon" cards; only GitHub Actions is selectable (Decided Q3 — user accepted the default (2026-12-19)).
- Non-goal: **More than one DevDigest agent per repository.** The runner requires exactly one
  manifest and the workflow file name is fixed (Decided Q2 — user accepted the default (2026-12-19)).
- Non-goal: Importing **individual CI findings** into the studio. Ingest records run-level
  counts, verdict, cost, duration and links; the findings themselves live in the GitHub review /
  comment the runner posted (Decided Q4 — user accepted the default (2026-12-19)).
- Non-goal: A public / tunnelled **push ingest endpoint**, webhooks, or a GitHub App.
- Non-goal: Background polling / auto-refresh of CI runs. Sync happens on page open and on a
  "Refresh" click (Decided Q9 — user accepted the default (2026-12-19)).
- Non-goal: Checking whether `OPENROUTER_API_KEY` is actually set in the repo's Actions Secrets
  (Decided Q8 — user accepted the default (2026-12-19)). The wizard shows a static checklist instead.
- Non-goal: Uninstall / remove-from-repo flows, detecting that the export PR was merged or
  closed, and editing manifest / skill / memory files in the Preview (only the workflow is
  editable).
- Non-goal: Persistent agent memory content — `.devdigest/memory.jsonl` is shipped **empty**
  (memory arrives in the homework).
- Non-goal: Touching the multi-run service, PR page or PR feed (owned by worktree A).
- Non-goal: Changing the review engine (reviewer-core) or the `AgentManifest` shape.

## User stories

- US-1: As an agent author, I want an "Add to CI" button on my agent's CI tab that walks me
  through Target → Preview → Configure → Install, so that I can deploy the agent without writing
  CI config by hand.
- US-2: As an agent author, I want to see every file that will be committed — manifest, skills,
  memory, runner, workflow — and edit the workflow before it ships, so that nothing surprising
  lands in my repo.
- US-3: As an agent author, I want to choose the PR triggers and how results are posted, with a
  hint on how to block merges, so that the CI behaviour matches my team's process.
- US-4: As a repo maintainer, I want the export to arrive as a PR from branch `devdigest/ci`, so
  that the CI configuration is reviewed like any other code.
- US-5: As an agent author without push rights or with a restricted token, I want to download the
  files as a zip, so that I can add them manually.
- US-6: As a security-conscious maintainer, I want the generated workflow to use least-privilege
  permissions, no `pull_request_target`, SHA-pinned actions and secrets only from Actions
  Secrets, so that adding the reviewer does not open a supply-chain or secret-leak hole.
- US-7: As a team lead, I want a CI Runs page showing runs that came back from GitHub — PR, repo,
  agent, verdict, findings, cost, duration, link to the Actions job — so that I can watch the
  agent's behaviour in CI.
- US-8: As an agent author, I want my agent's CI tab to list the repos it is installed in (with
  status and workflow version), its CI run history, and a "Fail CI on" selector, so that I can
  manage the agent's CI footprint in one place.
- US-9: As a studio user, I want CI results to be verified before they are recorded, so that a
  tampered or mismatched artifact cannot pollute my run history.

## Acceptance criteria (EARS)

### Wizard — entry and Target (US-1)

- AC-1: WHEN the user clicks "Add to CI" on an agent's CI tab (header button or empty-state CTA),
  the system shall open the Export Wizard modal at step 1 "Target" with the step indicator
  showing Target, Preview, Configure, Install.   _(observable: client component test — modal
  opens, step 1 active)_
- AC-2: The Target step shall show four target cards — GitHub Actions (badged "recommended",
  pre-selected), CircleCI, Jenkins, Generic CLI — where only GitHub Actions is selectable and the
  other three are rendered disabled with a "Coming soon" label (Decided Q3 — user accepted the default (2026-12-19)).
  _(observable: component test — disabled cards are not focus/click-selectable; Continue sends
  `target = 'gha'`)_
- AC-3: The wizard shall ask for exactly one target repository, chosen from the repositories
  already connected to the workspace, pre-filled with the currently active repo.
  _(observable: component test — repo select options equal the connected-repos list; default =
  active repo)_
- AC-4: IF the selected repository already has a DevDigest CI installation for a **different**
  agent, THEN the system shall block Continue and show "`<repo>` already runs agent `<name>` in
  CI — only one agent per repo is supported for now" (Decided Q2 — user accepted the default (2026-12-19)).
  _(observable: server returns a conflict error for export to that repo; wizard shows the message)_
- AC-5: The wizard shall let the user move Back to any earlier step without losing choices made
  in later steps during the same session, and closing the modal shall discard all wizard state
  without side effects.   _(observable: component test — Back/Continue round-trip preserves
  state; close triggers no API mutation)_

### Preview (US-2)

- AC-6: WHEN the user reaches the Preview step, the system shall display the list of files to be
  created, consisting of exactly: `.devdigest/agents/<agent-slug>.yaml`, one
  `.devdigest/skills/<skill-slug>.md` per skill attached to the agent, `.devdigest/memory.jsonl`,
  the runner bundle files under `.devdigest/runner/`, and
  `.github/workflows/devdigest-review.yml`.   _(observable: preview response lists these paths;
  UI renders them)_
- AC-7: The generated agent manifest shall be produced from the agent's current saved config
  (name, model, system prompt, skill slugs, strategy, `ci_fail_on`) and shall validate against the
  shared `AgentManifest` schema — the same schema the runner uses — before it is shown or
  committed.   _(observable: unit test — manifest YAML parses and `AgentManifest` validation
  succeeds; a round-trip test through the runner's manifest loader passes)_
- AC-8: The generated `.devdigest/memory.jsonl` shall be an empty file.   _(observable: unit
  test — contents length 0)_
- AC-9: The Preview shall render the workflow file in an editable text area marked "editable"
  and all other files read-only; runner bundle files shall be shown collapsed as one group
  ("runner — N files, X KB") rather than their minified contents.   _(observable: component
  test — only the workflow editor accepts input)_
- AC-10: WHEN the user edits the workflow text, the system shall commit exactly the edited text
  (no regeneration overwrites it) unless the user later changes Configure options, in which case
  the system shall ask "Regenerate workflow and discard your edits?" before replacing it.
  _(observable: component test — edit → Install sends edited text; changing triggers shows
  confirm)_
- AC-11: IF the (edited) workflow text is not valid YAML, or contains `pull_request_target`, THEN
  the system shall block Install and show the reason inline (Decided Q10 — user accepted the default (2026-12-19)).
  _(observable: server validation rejects both cases with a field error; unit tests)_
- AC-12: IF the runner bundle is not available to the studio at preview time, THEN the system
  shall show "CI runner bundle not built — build agent-runner and retry" and block Continue,
  instead of producing a file set without a runner.   _(observable: server test with missing
  bundle returns a typed error)_
- AC-13: WHERE the agent's configured provider is not OpenRouter, the Preview shall show a notice
  that CI always runs through OpenRouter with `OPENROUTER_API_KEY` and that the model id
  `<model>` must be valid on OpenRouter (Decided Q12 — user accepted the default (2026-12-19)).   _(observable: component
  test with a non-OpenRouter agent)_

### Configure (US-3)

- AC-14: The Configure step shall offer trigger toggles `pull_request: opened` (on),
  `pull_request: synchronize` (on) and `pull_request: reopened` (off by default), and shall
  require at least one to be on.   _(observable: component test — defaults; Continue disabled
  with zero triggers)_
- AC-15: The Configure step shall offer "Post results as" with options GitHub review
  (default, badged "recommended", hint "the only option that sets a verdict"), PR comment, and
  None (exit code only).   _(observable: component test)_
- AC-16: The Configure step shall show a "Secrets expected" checklist listing
  `OPENROUTER_API_KEY` ("add to the repo's Actions secrets") and `GITHUB_TOKEN`
  ("auto-provided by Actions"), without querying GitHub for secret existence (Default — pending
  answer Q8).   _(observable: component test; no network call)_
- AC-17: The Configure step shall show the merge-blocking hint: set "Fail CI on" on the CI tab so
  the run exits non-zero, then add the workflow's job as a required status check in branch
  protection.   _(observable: component test — hint text present)_

### Generated workflow — content and security (US-6)

- AC-18: The generated workflow shall trigger only on `pull_request` with the selected activity
  types, and shall never use `pull_request_target`.   _(observable: unit test on generated YAML)_
- AC-19: The generated workflow shall declare top-level `permissions` of exactly
  `contents: read` and `pull-requests: write`, and nothing else.   _(observable: unit test)_
- AC-20: The generated workflow shall run the runner bundle committed in the same repo directly
  with Node, and shall not reference any DevDigest marketplace action (the
  `devdigest/review-action@v1` line in the design is a placeholder that is not generated).
  _(observable: unit test — no `uses:` other than the pinned allow-list below)_
- AC-21: Every `uses:` step in the generated workflow shall reference a full 40-character commit
  SHA (with the human-readable version as a trailing comment), limited to: checkout,
  setup-node, and upload-artifact (Decided Q14 — user accepted the default (2026-12-19)).   _(observable: unit test —
  regex on every `uses:` line)_
- AC-22: The checkout step shall not persist credentials, and the workflow shall pass
  `OPENROUTER_API_KEY` only from `secrets.OPENROUTER_API_KEY` and the GitHub token only from the
  Actions-provided token, both via step `env`.   _(observable: unit test)_
- AC-23: The generated workflow shall pass the PR number and the chosen post-as mode to the runner
  via environment variables, and shall never interpolate PR title, PR body, branch names or any
  other `github.event.*` free-text field into a `run:` script.   _(observable: unit test — no
  `${{ github.event.pull_request.title|body|head.ref }}` anywhere)_
- AC-24: The generated workflow shall upload `devdigest-result.json` as an artifact named
  `devdigest-result` in a step that runs even when the review step fails (gate tripped), with a
  short retention (Default: 14 days), and shall set a job timeout (Default: 15 minutes).
  _(observable: unit test — `if: always()`, `retention-days`, `timeout-minutes`)_
- AC-25: The generated workflow shall begin with a header comment containing the DevDigest
  workflow version number and the agent slug.   _(observable: unit test)_

### Install — PR path and zip path (US-4, US-5)

- AC-26: WHEN the user chooses "Open a PR with these files" and clicks Install, the system shall
  write all preview files (with the edited workflow) as **one commit** on branch `devdigest/ci`
  and open a PR titled "Add DevDigest CI review" against the repo's default branch.
  _(observable: integration test with a fake GitHub adapter — one commit call containing all
  files, then one open-PR call; nothing written to the default branch)_
- AC-27: IF an open PR from `devdigest/ci` already exists in that repo, THEN the system shall add
  the new commit to that branch and return the existing PR's URL instead of opening a second PR.
  _(observable: integration test — find-open-PR hit → no new PR created)_
- AC-28: WHEN the PR is opened (or updated), the wizard shall show a success state with a link to
  the PR and a reminder to add `OPENROUTER_API_KEY` to the repo's Actions secrets.
  _(observable: component test)_
- AC-29: IF GitHub rejects the commit or PR (missing token, insufficient scope — including the
  `workflow` permission needed to write under `.github/workflows/` — branch protection, network
  failure), THEN the system shall show the GitHub reason in plain words, keep the wizard on the
  Install step with all edits intact, and offer the zip path as the fallback.   _(observable:
  integration test with adapter failure → typed error; component test shows fallback)_
- AC-30: WHEN the user chooses "Download files as a zip" and clicks Install, the system shall
  deliver a `.zip` whose entries are exactly the preview file set at the same paths (with the
  edited workflow), and shall make no GitHub write.   _(observable: test — zip entry list equals
  preview list; adapter write methods not called)_
- AC-31: WHEN an export succeeds by either path, the system shall create or update the agent's
  installation record for that repo with: target, post-as mode, triggers, install method
  (pr | zip), PR URL (if any), and a workflow version that increments by 1 on every successful
  export for that agent + repo pair (first export = 1).   _(observable: integration test — two
  exports → one installation, version 2)_
- AC-32: The export operation shall be idempotent per (agent, repo): repeating it never creates a
  second installation record or a second open PR.   _(observable: integration test)_

### Sync / ingest of CI results (US-7, US-9)

- AC-33: WHEN the CI Runs page or an agent's CI tab is opened, or the user clicks "Refresh", the
  system shall, for each installation, ask GitHub for completed runs of
  `devdigest-review.yml` in that repo that have not yet been ingested, newest first, capped at 20
  runs per installation per sync.   _(observable: integration test with fake GitHub — already
  ingested run ids are not re-requested)_
- AC-34: WHEN a completed run has a `devdigest-result` artifact, the system shall download it,
  validate the contained `devdigest-result.json` against the shared `CiResultArtifact` schema,
  and reject it unless **all** of these match GitHub's own run metadata: `repository_id` equals
  the installation repo's GitHub id, `commit_sha` equals the run's head SHA, `agent` equals the
  installed agent's slug, and `pr_number` equals the run's pull request number.
  _(observable: unit tests — one per mismatching field → rejected; all match → accepted)_
- AC-35: Request authenticity shall come from the pull model: the studio only ever reads results
  it fetched itself from the GitHub API over HTTPS with the user's stored GitHub token; the
  studio shall expose **no** endpoint that accepts results pushed from CI.
  _(observable: route inventory — no inbound ingest route; code review)_
- AC-36: WHEN an artifact passes validation, the system shall record exactly one run in the
  existing run model with `source = 'ci'`, linked to the agent, carrying findings count,
  per-severity counts, blockers, verdict, cost, duration, run time, commit SHA, the GitHub run id
  and the Actions run URL, and linked to the local PR record when that PR exists in the studio.
  _(observable: integration test against real Postgres — one `agent_runs` row with
  `source='ci'` + CI metadata)_
- AC-37: The system shall key ingested runs by GitHub run id, so that re-syncing never creates
  duplicates; a re-run attempt of the same GitHub run replaces the earlier result.
  _(observable: integration test — sync twice → same row count)_
- AC-38: IF a completed run has no artifact (runner crashed, artifact expired) or its artifact
  fails validation, THEN the system shall record the run with status "failed", a reason
  ("no result artifact" | "artifact rejected: <field>"), no counts, and the Actions URL — and
  shall never store the rejected artifact's content.   _(observable: integration test)_
- AC-39: The system shall derive run status as: `no_findings` when findings count is 0 and the
  gate did not trip; `succeeded` when findings > 0 and the gate did not trip; `failed` when the
  gate tripped (verdict request_changes) or per AC-38.   _(observable: unit test on the mapping)_
- AC-40: IF GitHub is unreachable or the token lacks permission to read Actions runs/artifacts
  for a repo, THEN the sync shall skip that repo, keep previously ingested runs visible, and show
  a per-repo warning ("Could not read Actions for `<repo>`: <reason>") instead of failing the
  whole page.   _(observable: integration test — one repo failing, other repo still synced)_
- AC-41: The system shall reject an artifact archive larger than 1 MB or a result JSON larger
  than 64 KB without parsing it, treating it as "artifact rejected: too large".
  _(observable: unit test)_

### Runner result artifact (US-9)

- AC-42: The runner shall include in `devdigest-result.json`, in addition to today's fields:
  `repository_id` and `repository` (owner/name) from the event payload, `commit_sha` = the PR
  head SHA (not the merge SHA), `verdict`, `blockers`, and `gate_triggered`; and shall still
  contain no secret, token, prompt text, diff text or PR body.   _(observable: agent-runner unit
  test — artifact validates; snapshot contains none of the env secret values)_
- AC-43: The runner shall read the post-as mode from the workflow-provided environment variable,
  so that the wizard's "Post results as" choice takes effect in CI without changing the
  `AgentManifest` shape.   _(observable: agent-runner test — env `none` → no GitHub post)_

### CI Runs page (US-7)

- AC-44: The system shall provide a "CI Runs" page reachable from a "CI Runs" item in the
  sidebar's GLOBAL section, listing ingested CI runs newest first (max 50 per page) with
  columns: time, PR (#number + title), repository, agent, status/verdict, findings by severity,
  cost, duration, and an "Actions" link opening the GitHub run in a new tab.
  _(observable: component test with fixture data; e2e/manual navigation)_
- AC-45: The CI Runs page shall offer filters by agent and by repository only (Default — pending
  answer Q9).   _(observable: component test — filter changes the request)_
- AC-46: WHILE a sync is in progress, the CI Runs page shall show a non-blocking "Syncing…"
  indicator and the "last synced <time>" label afterwards; existing rows stay visible.
  _(observable: component test)_
- AC-47: IF there are no ingested CI runs, THEN the CI Runs page shall show the empty state "No
  CI runs yet — once you export an agent to CI, every automated review shows up here" with a CTA
  that navigates to the Agents page.   _(observable: component test)_
- AC-48: The system shall render PR titles and any other GitHub-sourced text on the CI Runs page
  and CI tab as plain text (never as HTML/markdown), and shall only link to `https://github.com/`
  URLs.   _(observable: component test with a `<script>` title and a `javascript:` URL → escaped
  / not linked)_

### Agent CI tab (US-8)

- AC-49: WHILE an agent has no CI installations, the CI tab shall show the empty state "Not in CI
  yet" with an "Add to CI" CTA.   _(observable: component test)_
- AC-50: WHILE an agent has one or more installations, the CI tab shall show "Active in N repos",
  an "Add to CI" button, an "Update CI config" button, and one row per installation with:
  repo, target badge, install method, workflow version (`v<N>`), status (last ingested run's
  status, or "PR open — awaiting first run" / "No runs yet"), time of last activity, and the PR
  link when present.   _(observable: component test)_
- AC-51: WHEN the user clicks "Update CI config", the system shall open the Export Wizard with the
  repo selector limited to repos where this agent is installed and pre-filled with that
  installation's triggers and post-as mode; Install then follows AC-26/AC-27/AC-31.
  _(observable: component test — prefill; integration test — version increments)_
- AC-52: The CI tab shall show a "Fail CI on" selector with options Critical, Warning +, Any,
  Never, bound to the agent's `ci_fail_on`, saving on change (Decided Q6 — user accepted the default (2026-12-19)).
  _(observable: component test — change triggers agent update; reload shows saved value)_
- AC-53: WHERE the agent's `ci_fail_on` (or any other manifest field) changed after the last
  export to a repo, the installation row shall show "Config changed since v<N> — Update CI
  config to apply", because CI only uses the committed manifest (Decided Q7 — user accepted the default (2026-12-19)).
  _(observable: component/integration test — change fail-on → row shows the hint)_
- AC-54: The CI tab shall show the agent's CI run history: the same columns as the CI Runs page
  (minus agent), filtered to this agent, newest first, max 20.   _(observable: component test)_

## Edge cases

- Agent has zero skills → manifest has an empty skills list, no skill files are generated → AC-6, AC-7.
- Skill slug collides or contains path characters → slugs are normalised to kebab-case and file paths never escape `.devdigest/skills/` → AC-6 (planner: enforce in generator; test with `../x`).
- Agent saved with unsaved edits in the editor → export uses the last **saved** config → AC-7.
- Repo already contains a different `.devdigest/agents/*.yaml` committed outside the studio → runner fails with "expected exactly one manifest" in CI; studio cannot know → accepted: no handling (surfaced as a failed run with no artifact, AC-38).
- Second agent exported to a repo that has an installation for another agent → AC-4.
- `devdigest/ci` branch exists without an open PR (old PR closed/merged) → new commit goes on top of that branch and a new PR is opened → AC-26 (accepted: stale branch content beyond our files is not cleaned).
- Export PR is closed without merging → installation stays listed with "No runs yet" → accepted: no handling in v1 (Non-goal: merge detection).
- GitHub token lacks `workflow` scope (common with fine-grained/classic PATs) → AC-29 with zip fallback.
- Default branch protected / requires signed commits → PR path still works because we only write to `devdigest/ci`; if GitHub rejects the branch write → AC-29.
- Runner bundle missing → AC-12.
- User edits workflow into invalid YAML or adds `pull_request_target` → AC-11. Any other edit (e.g. removing permissions, unpinning actions) is the user's responsibility → accepted: the edited file still goes through PR review (AC-26).
- PR from a fork → Actions withholds secrets; runner fails on missing key; run shows "failed — no result artifact" → AC-38 (accepted: forks are not reviewed in v1).
- A PR that modifies `.devdigest/` or the workflow itself is reviewed by its own modified config (the workflow runs the PR's checkout) → accepted for v1: only users with write access can open same-repo PRs; forks get no secrets. Recorded as Q13.
- Gate trips → job fails, artifact still uploaded → AC-24, AC-39.
- Runner crashes before writing the artifact → AC-38.
- Artifact expired (retention passed) before the studio synced → AC-38 ("no result artifact").
- Artifact tampered by a malicious step / mismatched repo, SHA, agent or PR → AC-34, AC-38.
- Oversized / zip-bomb artifact → AC-41.
- Re-run of a workflow (same run id, new attempt) → AC-37.
- In-progress runs at sync time → not ingested until completed → AC-33.
- More than 20 new runs since last sync → oldest beyond the cap are picked up on the next sync → AC-33 (accepted).
- PR not known locally (repo not polled, PR closed) → run recorded with `pr_number` only, no local PR link → AC-36.
- GitHub rate limit / outage during sync → AC-40.
- Repo renamed / transferred → repository id still matches (id-based check); displayed name may be stale → accepted: no handling.
- Agent deleted → its installations are removed with it; CI runs keep their data with the agent shown as "deleted agent" → accepted (existing cascade / set-null behaviour).
- Two browser tabs sync at once → idempotent by run id → AC-37.
- Wizard closed mid-way → AC-5 (no side effects).

## Non-functional

- **Security (workflow):** AC-18 – AC-24 are mandatory and covered by unit tests on the generated
  YAML; the lab's rules are: `GITHUB_TOKEN` least privilege (`contents: read`,
  `pull-requests: write`), `OPENROUTER_API_KEY` only from Actions Secrets, `pull_request` only,
  external actions pinned to full SHA, untrusted PR text never interpolated into shell.
- **Security (secrets):** `OPENROUTER_API_KEY` and any GitHub token shall never appear in the
  manifest, any generated file, the zip, the result artifact, studio logs, traces, or API
  responses. Verified by a test that greps all generated files and the artifact for the secret
  values / `sk-`, `ghp_`, `github_pat_` patterns.
- **Security (ingest):** pull-only (AC-35); strict schema validation with unknown keys stripped;
  size caps (AC-41); field matching (AC-34). Studio GitHub token stays in the existing secrets
  store and is never sent to the browser.
- **Performance:** Preview generation p95 < 1 s locally (excluding first bundle read). Install
  (PR path) completes or fails within 30 s, using the GitHub adapter's existing timeout/retry.
  A sync over ≤ 5 installations with ≤ 20 new runs each completes within 15 s p95; already
  ingested runs cause no artifact download.
- **Accessibility:** wizard modal and both tables meet WCAG 2.1 AA: focus trapped in the modal and
  returned to the trigger on close, Esc closes, step indicator announces the current step
  (`aria-current="step"`), disabled target cards expose `aria-disabled`, status is never conveyed
  by colour alone (badge text required).
- **Simplicity budget:** no new external services, no new background jobs, no new runtime
  dependency in the runner bundle; at most one new server feature module; at most one migration.

## Cross-module interactions

Modules involved: **client** (wizard, CI tab, CI Runs page), **server** (new CI feature module:
manifest/workflow generation, export, sync/ingest, CI run listing), **agent-runner** (artifact
fields + post-as env), **shared contracts** (vendored in server and client), **GitHub** (external).
**reviewer-core is not changed** — the runner already uses it with the mandatory grounding gate.

```mermaid
sequenceDiagram
  participant U as User (client)
  participant S as Studio server
  participant GH as GitHub API
  participant GA as GitHub Actions (target repo)
  U->>S: preview export (agent, repo, triggers, post_as)
  S-->>U: file set (manifest, skills, memory, runner, workflow)
  U->>S: install (open_pr | zip, edited workflow)
  alt open_pr
    S->>GH: one commit on devdigest/ci + open/find PR
    GH-->>S: PR url | error
  end
  S-->>U: installation (+ pr_url) | zip | typed error
  Note over GA: PR merged by humans; later PRs trigger the workflow
  GA->>GH: post review/comment, upload devdigest-result artifact
  U->>S: open CI Runs / Refresh
  S->>GH: list completed runs, download new artifacts
  GH-->>S: run metadata + artifact zip
  S->>S: validate schema + repo id + head SHA + agent + PR number
  S-->>U: CI runs list (+ per-repo warnings)
```

Failure contract:
- client ↔ server: every failure returns a typed error code + human message (conflict on second
  agent, invalid workflow, runner bundle missing, GitHub write failed with reason, sync partial
  with per-repo warnings). The client never shows a raw stack.
- server ↔ GitHub: writes go only to branch `devdigest/ci`; failures are surfaced, never retried
  into a partial state (single commit = atomic). Reads during sync fail per repo, not per page.
- agent-runner ↔ studio: no direct connection. The only channel is the artifact on GitHub,
  validated by the shared `CiResultArtifact` schema on both ends.

### Coordination with worktree A (Multi-Agent Review) — process constraints

| Shared item | Who may change it | Rule |
|---|---|---|
| Sidebar navigation registry (client vendored UI `nav.ts`) | A and B | B adds exactly one "CI Runs" entry in GLOBAL; no reordering/removal of others. Conflicts resolved by B on rebase. |
| Server module registry (`server/src/modules/index.ts`) | A and B | B adds exactly one import + one entry for the CI module. |
| Shared contracts (vendored twice: server and client copies) | A: findings / attribution / multi-run shapes. B: only the CI section of the eval-ci contracts (`CiResultArtifact`, `CiInstallation`, `CiRun`, CI list/sync shapes) | Changes are additive; both copies must be byte-identical after every change. `AgentManifest` is **not** changed by B; it remains the single schema used by studio and runner. |
| Run model (`agent_runs`) | A owns attribution columns | B only inserts rows with `source='ci'`; B adds no columns to `agent_runs` — CI-specific metadata goes on the CI side (`ci_runs` / `ci_installations`). |
| DB migrations | A first, then B | A merges first; B rebases onto A and **regenerates** its migration so it is numbered after A's latest. |

Merge order: **A merges first, B rebases after** and re-runs all verification below. B's ingest
depends only on `agent_runs.source='ci'` existing today; if A's attribution adds required fields
to run records, B fills them with `source='ci'` / the CI run id on rebase.

Isolation: worktree B must run on its own Postgres instance or database and its own API/web ports
(not A's 5432 / 3001 / 3000 defaults simultaneously), so the two worktrees never share local
state. Exact values are a plan decision.

Verification (run in this worktree, after rebase too):
- `cd server && pnpm typecheck && pnpm exec vitest run --exclude '**/*.it.test.ts' && pnpm exec vitest run .it.test`
- `cd client && pnpm typecheck && pnpm test`
- `cd agent-runner && npm run typecheck && npm test && npm run build`
- `diff -r server/src/vendor/shared/contracts client/src/vendor/shared/contracts` → no output

## Contracts

Shapes only; field names follow the existing snake_case contracts. "+" = additive to an existing
contract.

**Export preview** (client → server): `{ agent_id, repo: "owner/name", target: "gha",
triggers: ("opened"|"synchronize"|"reopened")[] (≥1), post_as: "github_review"|"pr_comment"|"none" }`
→ `{ files: CiFile[] (path, contents, editable, + kind: "manifest"|"skill"|"memory"|"runner"|"workflow"),
notices: string[] }`.

**Export / install** (client → server) — existing `CiExportInput` +
`workflow_contents?: string` (the edited workflow; absent = generated) and `action:
"open_pr"|"files"`. Response — existing `CiExport` `{ installation, files, pr_url }`; for
`files` the user receives a zip of `files`.

**CiInstallation** + `post_as`, `triggers: string[]`, `install_method: "pr"|"zip"`,
`pr_url: string|null`, `workflow_version: int ≥1`, `repository_id: int|null` (GitHub id, captured
at export), derived read-only: `last_run_status: CiRunStatus|null`, `last_activity_at: string|null`,
`config_changed_since_export: boolean`.

**Agent CI tab read**: `{ installations: CiInstallation[], ci_fail_on, runs: CiRun[] }`.

**Sync** (client → server, no body) → `{ ingested: int, rejected: int,
warnings: { repo, reason }[], synced_at: string }`.

**CiRun list** (server → client), query `{ agent_id?, repo?, limit ≤ 50 }` → `CiRun[]`, existing
`CiRun` + `repo`, `agent_id`, `pr_title: string|null`, `verdict: Verdict|null`,
`critical|warning|suggestion: int|null`, `blockers: int|null`, `commit_sha: string|null`,
`github_run_id: int`, `failure_reason: string|null`. `github_url` = Actions run URL.

**CiResultArtifact** (runner → GitHub → studio) + `repository_id: int`,
`repository: "owner/name"`, `commit_sha: string (40 hex)`, `verdict: Verdict`, `blockers: int`,
`gate_triggered: boolean`. These new fields are optional in the schema (older artifacts still
parse) but **required by ingest** (missing ⇒ "artifact rejected: <field>").

**Workflow → runner env** (generated workflow → runner): PR number, post-as mode
(`github_review|pr_comment|none`), `OPENROUTER_API_KEY` (secret), GitHub token (Actions-provided).
`AgentManifest` unchanged.

**Files committed to the target repo**: `.devdigest/agents/<slug>.yaml`,
`.devdigest/skills/<slug>.md` ×N, `.devdigest/memory.jsonl` (empty), `.devdigest/runner/*`
(bundle), `.github/workflows/devdigest-review.yml`.

## Untrusted inputs

- **PR diff, title, body, branch names** in CI — consumed by the runner, which already routes
  them through reviewer-core's `wrapUntrusted()` and the mandatory `groundFindings()` gate. The
  workflow must not interpolate any of them into shell (AC-23).
- **`devdigest-result.json` and GitHub run metadata** pulled into the studio — data, not
  commands: schema-validated, size-capped, cross-checked (AC-34, AC-41), rendered as plain text
  (AC-48). PR titles from GitHub are never put into prompts.
- **User-edited workflow text** — validated only for YAML + `pull_request_target` (AC-11); it is
  committed for human PR review, never executed by the studio.
- **Skill bodies** (may originate from imported URLs) — copied verbatim into `.devdigest/skills/`
  as data; the runner treats them as it does locally.
- **Design sources** for this spec (screenshots, JSX) were treated as data; the
  `devdigest/review-action@v1` and `OPENAI_API_KEY` lines in the design are placeholders and are
  explicitly not followed (AC-20, AC-22).

## Open questions

Blocking (change the substance — answer before planning):
- [NEEDS CLARIFICATION: Q1 — How do results get back? Default: studio **pulls** artifacts via the GitHub API on page open / Refresh (no inbound endpoint, no tunnel; authenticity = our own authenticated GitHub read + repo-id / head-SHA / agent / PR cross-check). Alternative: authenticated push endpoint behind a tunnel (needs HMAC secret per installation, public URL).]
- [NEEDS CLARIFICATION: Q2 — One agent per repo in v1? Default: yes; exporting a different agent to an already-installed repo is blocked (runner requires exactly one manifest; workflow file name is fixed).]
- [NEEDS CLARIFICATION: Q3 — CircleCI / Jenkins / Generic CLI: Default: shown disabled "Coming soon"; only GitHub Actions generated.]
- [NEEDS CLARIFICATION: Q4 — Import individual CI findings? Default: no — run-level counts/verdict only; findings stay in the GitHub review. Keeps B independent of A's per-finding attribution.]

Non-blocking:
- [NEEDS CLARIFICATION: Q5 — Extend `CiResultArtifact` with repository_id, repository, commit_sha, verdict, blockers, gate_triggered (optional in schema, required by ingest)? Default: yes — needed for the lab's SHA/repo checks and the verdict column.]
- [NEEDS CLARIFICATION: Q6 — "Fail CI on" options: design shows 3 (Critical / Warning+ / Never), contract has 4 (+ Any). Default: show all 4 so every stored value is representable.]
- [NEEDS CLARIFICATION: Q7 — Fail-on / config changes apply only after "Update CI config" (new PR). Default: yes, with a "config changed since vN" hint.]
- [NEEDS CLARIFICATION: Q8 — Check repo secrets via API? Default: no; static checklist.]
- [NEEDS CLARIFICATION: Q9 — CI Runs refresh + filters: Default: sync on open + Refresh button, no auto-refresh; filters agent + repo only (no date/status/source chips).]
- [NEEDS CLARIFICATION: Q10 — Workflow edit validation: Default: block on invalid YAML or `pull_request_target`; everything else allowed (it goes through PR review).]
- [NEEDS CLARIFICATION: Q11 — Does the zip path create an installation record? Default: yes (install_method = zip) so its runs can be synced.]
- [NEEDS CLARIFICATION: Q12 — Agents whose provider is not OpenRouter: Default: CI always uses OpenRouter; show a notice about model-id validity rather than blocking.]
- [NEEDS CLARIFICATION: Q13 — PR that edits `.devdigest/` / the workflow is reviewed by its own modified config. Default: accept for v1 (same-repo writers only; forks get no secrets); later option: load config from the base branch or CODEOWNERS on `.devdigest/`.]
- [NEEDS CLARIFICATION: Q14 — Node runtime: Default: SHA-pinned `actions/setup-node` with Node 22 (deterministic) vs relying on the runner image's preinstalled Node (one fewer external action).]
