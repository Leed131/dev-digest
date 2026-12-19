# Implementation Plan: Export to CI (GitHub Actions) + CI Runs

## Overview
Connect existing building blocks (agent-runner bundle, `eval-ci` contracts, `ci_installations` /
`ci_runs` tables, GitHub commit/PR helpers, `ExportWizardSteps`) into the shortest end-to-end path:
an agent's CI tab → 4-step Export Wizard → one commit on `devdigest/ci` + PR (or a zip) → the
target repo's GitHub Actions runs the bundled runner → the studio **pulls** the
`devdigest-result` artifact back via the GitHub API and records it as an `agent_runs` row with
`source='ci'` + a `ci_runs` row. Source: `specs/2026-12-19-export-to-ci.md`
(SPEC-2026-12-19-export-to-ci, status approved, every open question = its written default).
The implementation must stay **very simple**; we iterate later.

## Execution mode
multi-agent (parallel) — the caller chose it. **At most 5 implementer agents in total** (T1–T5), at most 3 running at
once (Phase 2). Executed by `.claude/skills/run-plan` with `max-fix:2`. In this cloud run, the
`implementer`, `architecture-reviewer` and `plan-verifier` agent types may be emulated by
general-purpose agents told to follow `.claude/agents/<name>.md` verbatim.

Workflow rules for this run:
- **Implementers do NOT write tests.** No new `*.test.ts(x)` / `*.it.test.ts` files. Coverage = existing
  suites staying green + typecheck + the throwaway check commands in each task's Acceptance
  (run them in the shell, never commit them). Test authoring for the AC observables is deferred.
- Work only in the worktree `/home/user/devdigest-ci` (branch `feat/export-to-ci`). Never touch
  `/home/user/devdigest-review` (worktree A: multi-run service, PR page/feed, reviews module).
- No commits/pushes from implementers; the orchestrator ends at a review-clean tree.
- `insights/INSIGHTS.md` files: only the task listed as owner may append; other tasks put their
  insight candidates in their final report.

## Requirements (verified)
Requirements are the spec's AC-1…AC-54 (EARS), grouped here. Every AC maps to a task in the
traceability table below.
- R1 (AC-1–AC-5): wizard opens from CI tab; Target step with GHA selectable + 3 disabled "Coming
  soon" cards; one repo from connected repos (default = active repo); second agent on a repo is
  blocked with the spec's message; Back keeps state, Close discards with no mutation.
- R2 (AC-6–AC-13): Preview lists exactly manifest, skills, empty memory, runner bundle, workflow;
  manifest validates against shared `AgentManifest`; only the workflow is editable; edited text is
  committed verbatim; regenerate asks for confirmation; invalid YAML / `pull_request_target` blocks
  Install; missing runner bundle → typed error; non-OpenRouter notice.
- R3 (AC-14–AC-17): Configure: triggers (opened/synchronize on, reopened off, ≥1), post-as
  (github_review default / pr_comment / none), static secrets checklist, merge-blocking hint.
- R4 (AC-18–AC-25): generated workflow security: `pull_request` only, permissions exactly
  `contents: read` + `pull-requests: write`, runs the committed bundle with Node, SHA-pinned
  checkout/setup-node/upload-artifact only, no persisted credentials, secrets only via step env,
  PR number + post-as via env, no `github.event.*` free text, artifact upload `if: always()`
  with `retention-days: 14`, `timeout-minutes: 15`, header comment with version + agent slug.
- R5 (AC-26–AC-32): one commit on `devdigest/ci` + PR "Add DevDigest CI review" (reuse open PR);
  success state; GitHub failure → plain reason + zip fallback, edits intact; zip with exactly the
  preview files and no GitHub write; installation upsert with version +1; idempotent per
  (agent, repo).
- R6 (AC-33–AC-41): pull-based sync on page open / Refresh; ≤20 completed runs per installation,
  not re-requesting ingested ones; artifact validation + cross-check (repo id, head SHA, agent,
  PR number); no inbound ingest route; one `agent_runs` (`source='ci'`) + CI metadata per run;
  keyed by GitHub run id (re-run attempt replaces); failed-run recording with reason; status
  mapping; per-repo warnings; 1 MB archive / 64 KB JSON caps.
- R7 (AC-42–AC-43): runner artifact adds `repository_id`, `repository`, `commit_sha` (PR head),
  `verdict`, `blockers`, `gate_triggered`, still no secrets/prompt/diff/body; post-as from env.
- R8 (AC-44–AC-48): CI Runs page in sidebar GLOBAL section, columns, filters agent + repo,
  "Syncing…" + "last synced", empty state with CTA to Agents, plain-text rendering + only
  `https://github.com/` links.
- R9 (AC-49–AC-54): CI tab: empty state; installations list ("Active in N repos", rows with repo,
  target, method, `v<N>`, status, last activity, PR link); "Update CI config" (repo-limited,
  prefilled); "Fail CI on" selector (4 options, save on change); "Config changed since v<N>" hint;
  agent CI run history (max 20).
- R10 (Non-functional / process): secrets never in generated files, zip, artifact, logs, API
  responses; ≤1 new server module; ≤1 migration; no new runtime dependency in the runner bundle;
  both vendored `eval-ci.ts` copies kept in sync; shared registries edited by one-line additive
  edits only; B's migration regenerated after A merges.

### Traceability (AC → task)
| ACs | Task(s) |
|---|---|
| AC-1, 2, 3, 5, 9, 10, 13, 14, 15, 16, 17, 28, 29 (UI part) | T4 |
| AC-4, 11, 12, 29, 30 (server part + UI message) | T3 (server), T4 (UI) |
| AC-6, 7, 8, 18–27, 31, 32, 33–41 | T3 (uses T1 contracts/DB/adapter) |
| AC-34, 37, 41 storage + adapter reads | T1 (schema, unique key, adapter `downloadArtifact` cap) + T3 |
| AC-42, 43 | T2 (+ T1 contract fields) |
| AC-44–48, 49, 50, 51 (entry/prefill wiring), 52, 53 (display), 54 | T5 |
| AC-51 (wizard update mode), AC-53 (hash computed server-side) | T4 / T3 |
| R10 (contracts sync, migration, registries) | T1 (contracts, migration), T3 (`modules/index.ts`), T5 (`nav.ts`) |

## Open questions & recommendations
All spec questions are decided (defaults). Remaining planning-level decisions, each with the default
this plan uses. Each one is marked "assumed default — confirm".
- Q: `CiInstallation.repository_id` (spec Contracts) is not used by any AC beyond AC-34, and AC-34 says the
  match is against "GitHub's own run metadata". → default: **do not store it**; compare
  `artifact.repository_id` with the workflow run's `repository.id` returned by GitHub for that repo.
  Saves a column, an adapter call and an export-time round trip. (assumed default — confirm)
- Q: `agent` identity in the artifact. The runner writes `agent = manifest.name` (existing test
  asserts `'Security Reviewer'`). AC-34 compares with "the installed agent's slug". → default: no runner
  change. The installation stores `agent_slug` at export. Ingest compares `slugify(artifact.agent) === agent_slug`. (assumed default — confirm)
- Q: AC-53 "config changed". → default: store `manifest_hash` (sha256 of the exported manifest
  YAML) on the installation. On read, regenerate the manifest from the current saved agent and
  compare. This catches every manifest field, including skills, with no versioning logic.
- Q: The sidebar has no GLOBAL section today (`client/src/vendor/ui/nav.ts` has WORKSPACE and
  SKILLS LAB). → default: T5 appends one new `{ section: "GLOBAL", items: [ciRuns] }` group. If A also adds
  GLOBAL, B merges its item into A's group on rebase.
- Rec (spec gap): the spec's verification line `diff -r server/.../contracts client/.../contracts → no
  output` **cannot pass**. Six contract files already differ: `.js` import suffixes, plus the client
  copy has no `AgentManifest` and older enums. This plan uses a targeted check on `eval-ci.ts` instead (see T1
  Acceptance). It does not touch files owned by A or unrelated files.
- Rec (simplicity — what I would cut, user decides): (1) **zip path AC-30**. It is the only reason for the
  binary route, the client blob download and zip *writing*. Cut it to v2 and AC-29's fallback becomes "copy
  files manually". (2) **AC-53 config-changed hint**. It is cheap with a hash, but not needed for the end-to-end path. (3)
  **AC-51 repo-limited prefill**. Instead, "Update CI config" could reuse the plain wizard. (4)
  `repository_id` column (see above). The plan implements (1)–(3) because they are approved ACs, but
  keeps each one isolated so it can be removed without ripple.
- Rec (PR split for the homework): see "Agent-runner PR split" under Architecture changes.
- Rec (next steps): (a) human approves this plan. (b) optional `architecture-reviewer-lite` pass on
  the plan before Phase 1. (c) `run-plan plan:docs/plans/2026-12-19-export-to-ci.md max-fix:2`.
  (d) post-gate: `architecture-reviewer` + `plan-verifier` in parallel. (e) fix loop ≤2 iterations,
  ≤2 fix implementers per iteration. (f) `pr-self-review`. (g) later, out of this run: `test-writer` for
  the AC "observable" tests (especially AC-18–24 and AC-34/41 security checks). (h) record tokens, wall-clock,
  review time and conflicts for the homework summary.

## Affected modules & contracts
- server — new feature module `server/src/modules/ci/` (preview, export PR/zip, agent CI overview,
  run list, pull-sync/ingest). Schema additions to `ci_installations` / `ci_runs` + one migration.
  Three additive `GitHubClient` methods (port, Octokit, mock). New dep `yaml` only (server; user decision 2026-12-19: yaml yes, fflate NO — zip handled by own code).
- agent-runner — additive artifact fields from the event payload (small diff; see split note).
- client — Export Wizard, CI tab in the Agent editor, global CI Runs page, one nav entry.
- reviewer-core — **unchanged**. e2e — unchanged.
- Contracts: **edit (additive) the CI section of existing `eval-ci.ts`**, in both copies
  (`server/src/vendor/shared/contracts/eval-ci.ts`, `client/src/vendor/shared/contracts/eval-ci.ts`).
  **Explicit callout:** this edits an existing shared contract. All edits are additive or optional, except two:
  (a) `CiExportInput.triggers` narrows `string[]` → `CiTrigger[]` with min 1 and changes its default to
  `['opened','synchronize']` (spec AC-14). (b) `CiRun` gains required `repo` + `github_run_id`. Nothing
  constructs or consumes these shapes today (no `ci` module exists), so there is no ripple. `AgentManifest` is
  not changed. It is only *copied* into the client copy so the two files match.
  `server/src/vendor/shared/adapters.ts` gets 2 interfaces + 3 methods on `GitHubClient`
  (additive). The client copy of `adapters.ts` is not touched, because the client does not use `GitHubClient`.

## Architecture changes
- **Domain/contracts** — `eval-ci.ts` CI section (both copies), exact shapes:
  - `CiPostAs = z.enum(['github_review','pr_comment','none'])`; `CiTrigger = z.enum(['opened','synchronize','reopened'])`;
    `CiFileKind = z.enum(['manifest','skill','memory','runner','workflow'])`; `CiInstallMethod = z.enum(['pr','zip'])`.
  - `CiFile` + `kind: CiFileKind.optional()`.
  - `CiPreviewInput = { repo: string.min(1), target: z.literal('gha').default('gha'), triggers: CiTrigger[].min(1), post_as: CiPostAs }`;
    `CiPreview = { files: CiFile[], notices: string[], workflow_version: int }`.
  - `CiExportInput`: `post_as: CiPostAs.default('github_review')`, `triggers: CiTrigger[].min(1).default(['opened','synchronize'])`,
    `+ workflow_contents: z.string().max(65536).optional()`. Other fields stay as they are.
  - `CiInstallation` + `post_as`, `triggers: string[]`, `install_method`, `pr_url: string|null`,
    `workflow_version: int≥1`, `last_run_status: CiRunStatus|null`, `last_activity_at: string|null`,
    `config_changed_since_export: boolean`.
  - `CiRun` + `repo: string`, `agent_id: string|null`, `pr_title`, `verdict: Verdict|null`,
    `critical|warning|suggestion|blockers: int|null`, `commit_sha: string|null`, `github_run_id: int`,
    `failure_reason: string|null` (existing fields kept; `github_url` = Actions run URL).
  - `CiResultArtifact` + optional `repository_id: int`, `repository: string`, `commit_sha: /^[0-9a-f]{40}$/`,
    `verdict: Verdict`, `blockers: int`, `gate_triggered: boolean` (optional in schema, required by ingest).
  - `CiSyncResult = { ingested: int, rejected: int, warnings: {repo, reason}[], synced_at: string }`;
    `CiAgentOverview = { installations: CiInstallation[], ci_fail_on: CiFailOn, runs: CiRun[] }`;
    `CiRunsQuery = { agent_id?: uuid, repo?: string, limit: z.coerce.number().int().min(1).max(50).default(50) }`.
- **Infrastructure / DB** — `server/src/db/schema/ci.ts`:
  - `ci_installations` + `post_as text NOT NULL DEFAULT 'github_review'`, `triggers jsonb NOT NULL DEFAULT '[]'`,
    `install_method text NOT NULL DEFAULT 'pr'`, `pr_url text`, `workflow_version integer NOT NULL DEFAULT 1`,
    `agent_slug text NOT NULL DEFAULT ''`, `manifest_hash text`, `updated_at timestamptz NOT NULL DEFAULT now()`,
    `UNIQUE (agent_id, repo)` (AC-32 upsert target).
  - `ci_runs` + `github_run_id bigint` (mode number) with `UNIQUE`, `run_attempt integer`, `repo text`,
    `pr_title text`, `commit_sha text`, `verdict text`, `critical/warning/suggestion/blockers integer`,
    `duration_ms integer`, `failure_reason text`, `agent_run_id uuid REFERENCES agent_runs ON DELETE SET NULL`,
    index on `ci_installation_id` and `agent_run_id`.
  - **No column added to `agent_runs`** (A owns it). Ingest inserts `agent_runs` rows with
    `source='ci'` only.
  - One migration, `server/src/db/migrations/0012_*.sql` (+ `meta/0012_snapshot.json`, `_journal.json`),
    via `cd server && pnpm db:generate`. **Must be regenerated as 0013 after A merges**. A takes 0012.
- **Infrastructure / adapter** — `server/src/vendor/shared/adapters.ts`:
  ```ts
  export interface WorkflowRunMeta { id: number; run_attempt: number; head_sha: string; html_url: string;
    pr_number: number | null; repository_id: number; display_title: string; created_at: string; updated_at: string; }
  export interface RunArtifactMeta { id: number; name: string; size_in_bytes: number; expired: boolean; }
  // on GitHubClient:
  listWorkflowRuns(repo: RepoRef, workflowFile: string, opts: { perPage: number }): Promise<WorkflowRunMeta[]>; // status=completed, newest first
  listRunArtifacts(repo: RepoRef, runId: number): Promise<RunArtifactMeta[]>;
  downloadArtifact(repo: RepoRef, artifactId: number, maxBytes: number): Promise<Uint8Array>; // throws if > maxBytes
  ```
  Implemented in `server/src/adapters/github/octokit.ts` (`rest.actions.listWorkflowRuns` with
  `status:'completed'`, `rest.actions.listWorkflowRunArtifacts`, `rest.actions.downloadArtifact`
  with `archive_format:'zip'`, all wrapped in the existing `withRetry(withTimeout(...))`).
  `MockGitHubClient` in `server/src/adapters/mocks.ts` gets options `workflowRuns`, `artifacts`,
  `artifactZips` and in-memory implementations. The container needs no change: `container.github()` already returns
  the port.
- **Application/presentation** — `server/src/modules/ci/` (one module, onion layout):
  - `constants.ts` — `WORKFLOW_FILE='devdigest-review.yml'`, `CI_BRANCH='devdigest/ci'`,
    `PR_TITLE='Add DevDigest CI review'`, `ARTIFACT_NAME='devdigest-result'`, `RESULT_FILE='devdigest-result.json'`,
    `MAX_ARCHIVE_BYTES=1_048_576`, `MAX_RESULT_BYTES=65_536`, `SYNC_RUNS_PER_INSTALL=20`,
    `RUNS_PAGE_MAX=50`, `AGENT_RUNS_MAX=20`, `PINNED_ACTIONS` (checkout/setup-node/upload-artifact:
    `{ sha, version }`), `DEFAULT_RUNNER_DIST_DIR` resolved from `import.meta.url` to `<repo>/agent-runner/dist`.
  - `helpers.ts` (pure) — `slugify()` (kebab-case, `[a-z0-9-]` only, never empty, so `../x` → `x`),
    `deriveRunStatus()` (AC-39), `toCiRunDto()`, `toInstallationDto()`, `isGithubUrl()`.
  - `manifest.ts` (pure) — `buildManifestYaml(agent, skillSlugs)` → YAML string validated with
    `AgentManifest.parse` before return. `manifestHash(yaml)` uses sha256.
  - `workflow.ts` (pure) — `buildWorkflowYaml({ agentSlug, version, triggers, postAs })` from the
    template below. `validateWorkflowText(text)` returns `null` or a reason: invalid YAML, or contains `pull_request_target`.
  - `files.ts` — `readRunnerBundle(dir)` reads the files under `agent-runner/dist` recursively and throws
    `AppError('ci_runner_missing', 'CI runner bundle not built — build agent-runner and retry', 409)`
    when `index.js` is absent. `buildFileSet(...)` returns `CiFile[]` in the AC-6 order, all with `kind`,
    and only the workflow has `editable: true`.
  - `ingest.ts` (pure) — `extractResultJson(zip: Uint8Array)` uses the module's own minimal zip reader (`zip.ts`: walk the central directory, `node:zlib` `inflateRawSync` for method 8, stored for method 0; no new dependency). It rejects
    `originalSize > MAX_RESULT_BYTES` before inflating, and it throws a typed "too large" error. Also
    `checkArtifact(parsed, run, install)` returns `{ ok: true, data } | { ok: false, reason: 'artifact rejected: <field>' }`.
    Check order: schema → required new fields → `repository_id` = `run.repository_id` →
    `commit_sha` = `run.head_sha` → `slugify(agent)` = `install.agent_slug` → `pr_number` = `run.pr_number`.
  - `zip.ts` — `buildZip(files: CiFile[]): Uint8Array` — own store-only (method 0) writer with CRC-32, plus the minimal reader above; no new dependency.
  - `repository.ts` — the Drizzle queries only. It handles installations (by agent, by repo, upsert on
    `(agent_id, repo)`, list for workspace), runs (known `github_run_id → run_attempt` map, list with
    filters joined to installation/agent, latest per installation) and the read-only reads of
    `agents`/`agent_skills`/`skills`/`repos`/`pull_requests`. It also has `recordCiRun(...)`, which in **one transaction**
    upserts `ci_runs` on `github_run_id` and inserts or updates the linked `agent_runs` row (`source='ci'`).
  - `service.ts` — `CiService(container, runnerDir = DEFAULT_RUNNER_DIST_DIR)` with `preview`,
    `exportPr`, `exportZip`, `agentOverview`, `listRuns`, `sync`. It does orchestration only: no SQL and no `new` adapters.
    It gets GitHub via `container.github()`.
  - `routes.ts` — six routes, all workspace-scoped through `getContext`:
    `POST /agents/:id/ci/preview` (body `CiPreviewInput` → `CiPreview`),
    `POST /agents/:id/ci/export` (body `CiExportInput`, `action` must be `open_pr` → `CiExport`),
    `POST /agents/:id/ci/export.zip` (body `CiExportInput` → `application/zip` attachment),
    `GET /agents/:id/ci` (→ `CiAgentOverview`), `GET /ci/runs` (query `CiRunsQuery` → `CiRun[]`),
    `POST /ci/sync` (no body → `CiSyncResult`). **No route accepts results from CI** (AC-35).
  - Registry: `server/src/modules/index.ts` gets one import line and one `ci,` entry.
- **Generated workflow template** (T3 `workflow.ts`; values in `{}`; SHAs come from `PINNED_ACTIONS`):
  ```yaml
  # DevDigest CI review — workflow v{version} — agent: {agentSlug}
  # Generated by DevDigest. Runs the bundled reviewer committed under .devdigest/runner/.
  name: DevDigest review
  on:
    pull_request:
      types: [{triggers joined by ", "}]
  permissions:
    contents: read
    pull-requests: write
  jobs:
    review:
      runs-on: ubuntu-latest
      timeout-minutes: 15
      steps:
        - uses: actions/checkout@{sha} # {version}
          with:
            persist-credentials: false
        - uses: actions/setup-node@{sha} # {version}
          with:
            node-version: 22
        - name: DevDigest review
          run: node .devdigest/runner/index.js
          env:
            OPENROUTER_API_KEY: ${{ secrets.OPENROUTER_API_KEY }}
            GITHUB_TOKEN: ${{ github.token }}
            PR_NUMBER: ${{ github.event.pull_request.number }}
            DEVDIGEST_POST_AS: {postAs}
        - name: Upload DevDigest result
          if: always()
          uses: actions/upload-artifact@{sha} # {version}
          with:
            name: devdigest-result
            path: devdigest-result.json
            retention-days: 14
            if-no-files-found: ignore
  ```
  Get the SHAs at implementation time and write them as literals. **Never invent them**:
  `gh api repos/actions/checkout/commits/v4.2.2 --jq .sha`,
  `gh api repos/actions/setup-node/commits/v4.1.0 --jq .sha`,
  `gh api repos/actions/upload-artifact/commits/v4.6.0 --jq .sha`. The `commits/<tag>` endpoint dereferences annotated tags.
- **Client (RSC boundary)** —
  - `client/src/app/ci-runs/page.tsx` is a thin server component. It renders a `"use client"` `CiRunsView`.
  - CI tab and wizard are client components, under the already-client `AgentEditor` tree.
  - Data access goes through TanStack Query hooks in two new domain files, `client/src/lib/hooks/ci-export.ts` (T4)
    and `client/src/lib/hooks/ci-runs.ts` (T5). They are imported directly. The `hooks/index.ts` barrel is **not** edited.
  - Strings live in `next-intl`: T4 extends the existing `client/messages/en/ci.json`. T5 adds a new namespace
    `client/messages/en/ciRuns.json` and one key in `agents.json`.
  - Shared runs table: `client/src/components/ci-runs-table/` is used by both the page and the CI tab.
  - **Fixed props contract between T4 and T5**:
    ```ts
    // client/src/app/agents/[id]/_components/AgentEditor/_components/CiTab/ExportWizard/index.ts
    export interface ExportWizardProps {
      agent: Agent;
      open: boolean;
      onClose: () => void;
      /** When set → "Update CI config" mode: repo select limited to these, prefilled from the chosen one. */
      installations?: CiInstallation[];
    }
    export function ExportWizard(props: ExportWizardProps): JSX.Element;
    ```
- **Agent-runner PR split (homework)** — the large technical diff is the **base package already
  committed** in `0df3ab7 add agent-runner`. That covers 20 files and about 2.6k lines: the whole `agent-runner/` package, lockfile,
  tests, and `DEVDIGEST_POST_AS` support, so AC-43 is already met by `src/index.ts`. Open it as **its own PR,
  merged first** (PR-0: cherry-pick `0df3ab7` onto `main`). This feature's runner change (T2) is
  small: three files, `context.ts` / `artifact.ts` / `run.ts`, plus one insights entry. It stays in the feature PR because it
  depends on T1's contract fields. `agent-runner/dist/` stays gitignored (`agent-runner/.gitignore`). It is
  built with `npm run build` and embedded at export time by the server reading `agent-runner/dist/**`.

```mermaid
flowchart LR
  T1["T1 foundation: contracts x2, DB+migration, GitHub adapter, deps"] --> T2["T2 agent-runner artifact fields"]
  T1 --> T3["T3 server ci module"]
  T1 --> T4["T4 client Export Wizard"]
  T4 --> T5["T5 client CI tab + CI Runs page + nav"]
  T2 --> G{{"Gate: architecture-reviewer + plan-verifier (parallel), fix loop max 2"}}
  T3 --> G
  T5 --> G
```

## Phased tasks

### Phase 1 — Foundation (1 implementer)
- **T1**
  - **Action:** (1) Edit the CI section of both `eval-ci.ts` copies with the exact shapes in
    "Architecture changes". Also copy the existing `AgentManifest` block into the client copy, and import
    `Provider, CiFailOn` there, so both files are identical apart from `.js` import suffixes. (2) Extend
    `server/src/db/schema/ci.ts` as specified. Run `cd server && pnpm db:generate`. Inspect the SQL: it must only
    `ALTER TABLE ci_installations` / `ci_runs` and create their indexes/unique constraints. Strip any
    spurious re-emitted columns from older migrations. (3) Add the 2 interfaces + 3 methods to `GitHubClient` in
    `server/src/vendor/shared/adapters.ts`. Implement them in `OctokitGitHubClient`, with the existing
    retry/timeout wrappers. `downloadArtifact` returns `new Uint8Array(res.data as ArrayBuffer)` and throws
    `ExternalServiceError` if the length is greater than `maxBytes`. `pr_number` = `run.pull_requests?.[0]?.number ?? null`, and
    `repository_id` = `run.repository.id`. Add them to `MockGitHubClient` too, with option arrays and `public downloaded: number[]`.
    (4) `cd server && pnpm add yaml` (server only; check that the lockfile updates).
  - **Module:** server (+ client contract copy)
  - **Type:** backend
  - **Skills to use:** onion-architecture, drizzle-orm-patterns, postgresql-table-design, zod, typescript-expert, security
  - **Owned paths:** `server/src/vendor/shared/contracts/eval-ci.ts`, `client/src/vendor/shared/contracts/eval-ci.ts`,
    `server/src/db/schema/ci.ts`, `server/src/db/migrations/0012_*.sql`, `server/src/db/migrations/meta/0012_snapshot.json`,
    `server/src/db/migrations/meta/_journal.json`, `server/src/vendor/shared/adapters.ts`,
    `server/src/adapters/github/octokit.ts`, `server/src/adapters/mocks.ts`, `server/package.json`, `server/pnpm-lock.yaml`
  - **Depends-on:** none
  - **Risk:** medium (shared contract + migration + shared mocks)
  - **Known gotchas:** If an older migration snapshot is missing, `db:generate` re-emits old columns, so strip them (server
    INSIGHTS 2026-06-30). Snapshot 0011 now exists, but inspect anyway. Never edit existing migrations. Migrations
    never auto-run. `$inferSelect` types never leave the repository. The server typecheck baseline is **9 pre-existing
    errors**, all in `src/modules/reviews/repository/run.repo.severity.test.ts` (A's area; do not fix). `mocks.ts`
    is shared by every unit test, so changes must be purely additive. Do not edit `client/src/vendor/shared/adapters.ts`.
    Do not touch the `agent_runs` schema.
  - **Acceptance:**
    - `cd server && pnpm typecheck 2>&1 | grep -c "error TS"` → `9`, and every error is still in `run.repo.severity.test.ts`.
    - `cd client && pnpm typecheck` → 0 errors.
    - `cd server && env -u GIT_SSL_CAINFO $(env | grep -o '^GIT_CONFIG_[^=]*' | sed 's/^/-u /') pnpm exec vitest run --exclude '**/*.it.test.ts'` → all pass (baseline 268/268).
    - `diff <(sed "s/\.js'/'/g" server/src/vendor/shared/contracts/eval-ci.ts) client/src/vendor/shared/contracts/eval-ci.ts`
      → the only output is the pre-existing `ConformanceInput.provider` enum line, and the CI section has no differences.
    - `ls server/src/db/migrations/*.sql | wc -l` → 13. `grep -c "agent_runs" server/src/db/migrations/0012_*.sql`
      → only the FK reference from `ci_runs.agent_run_id`, and no `ALTER TABLE "agent_runs"`.
    - `grep -n "listWorkflowRuns\|listRunArtifacts\|downloadArtifact" server/src/vendor/shared/adapters.ts server/src/adapters/github/octokit.ts server/src/adapters/mocks.ts` → 3 hits per file.
    - `grep -n '"yaml"' server/package.json` → appears under `dependencies`; `fflate` must NOT appear.

### Phase 2 — Runner, server module, wizard (3 implementers in parallel; owned paths disjoint)
- **T2**
  - **Action:** Add the artifact fields (AC-42) with no change to existing fields and no new dependency.
    In `context.ts`, extend `PullRequestEventPayload` / `PrContext` with `repositoryId?: number` (`repository.id`),
    `repositoryFullName?: string` (`repository.full_name`) and `headSha?: string` (`pull_request.head.sha`), all read from
    the event payload. In `artifact.ts`, extend `BuildResultArtifactInput` with optional `repositoryId`,
    `repository`, `commitSha`, `verdict`, `blockers`, `gateTriggered`, and emit them only when defined, so old
    fixtures still validate. In `run.ts`, pass them from `ctx`, `blockers` and `triggered`. `verdict` comes from
    `payload.event` (`REQUEST_CHANGES`→`request_changes`, `APPROVE`→`approve`, `COMMENT`→`comment`), which is
    deterministic and never `outcome.review.verdict`. Do not put any env value, prompt, diff or PR body
    into the artifact. Keep `agent = manifest.name`. AC-43 is already implemented (`DEVDIGEST_POST_AS` in `src/index.ts`),
    so verify it and do not rewrite it. Append one entry to `agent-runner/insights/INSIGHTS.md`. It closes the existing Open Question, because
    the workflow now sets `DEVDIGEST_POST_AS`.
  - **Module:** agent-runner
  - **Type:** core
  - **Skills to use:** typescript-expert, zod, security, engineering-insights
  - **Owned paths:** `agent-runner/src/context.ts`, `agent-runner/src/artifact.ts`, `agent-runner/src/run.ts`, `agent-runner/insights/INSIGHTS.md`
  - **Depends-on:** T1
  - **Risk:** low
  - **Known gotchas:** `agent-runner/node_modules` is empty in this worktree, so first run
    `cd agent-runner && pnpm install --frozen-lockfile`. `reviewer-core/node_modules` must exist, or the typecheck fails
    on zod/openai (INSIGHTS). Narrow `RunCiResult` on `artifact === null`, not on `error`. reviewer-core
    invariants are non-negotiable (grounding gate, `wrapUntrusted`, deterministic gate). `dist/` is gitignored, so never
    commit it.
  - **Acceptance:**
    - `cd agent-runner && npm run typecheck && npm test && npm run build` → all green (existing 19+ tests unchanged).
    - `grep -c "^import\|require(" agent-runner/dist/index.js` → `0` (bundle self-contained).
    - `grep -n "repository_id\|commit_sha\|gate_triggered\|blockers\|verdict" agent-runner/src/artifact.ts` → every field is present.
    - `grep -n "OPENROUTER_API_KEY\|GITHUB_TOKEN\|system_prompt\|body" agent-runner/src/artifact.ts` → no hits (no secrets or free text in the artifact).
    - `git diff --stat -- agent-runner` → only the 4 owned files.

- **T3**
  - **Action:** Create `server/src/modules/ci/` exactly as laid out in "Architecture changes", including the
    workflow template. Register it with one import and one `ci,` entry in `server/src/modules/index.ts`.
    Service flows:
    **preview**:
    1. Load the agent in the workspace, or return 404.
    2. Require that the repo is connected in the workspace (`repos.full_name`), or return 404.
    3. If an installation exists for that repo with another agent, throw `AppError('ci_repo_taken', "<repo> already runs agent <name> in CI — only one agent per repo is supported for now", 409)` (AC-4).
    4. Read the runner bundle (AC-12).
    5. Build the manifest from the **saved** agent and its linked skills, in link order, with slugs normalised.
    6. Build the workflow with `version = (existing?.workflow_version ?? 0) + 1`.
    7. Add the empty memory file.
    8. Notices: include the OpenRouter notice when `agent.provider !== 'openrouter'` (AC-13).

    **exportPr**:
    1. Repeat the preview checks.
    2. Use `workflow_contents ?? generated`, run `validateWorkflowText`, and on failure throw `ValidationError` with field `workflow_contents` (AC-11).
    3. Call `gh.commitFiles({ branch: CI_BRANCH, base: repo.defaultBranch, message, files })` once.
    4. Call `gh.findOpenPr`, and only if none is found call `gh.openPullRequest`.
    5. Map any GitHub error to `AppError('ci_github_write_failed', <plain reason incl. HTTP status / "workflow scope required">, 502)` (AC-29).
    6. **Only after success**, upsert the installation: version +1, `install_method='pr'`, `pr_url`, `agent_slug`, `manifest_hash`, triggers, post_as.

    **exportZip**: the same steps without any GitHub call. It returns `buildZip(files)`, and the upsert uses `install_method='zip'`, `pr_url=null` (AC-30, AC-31).

    **sync(workspaceId)**:
    1. Process installations sequentially.
    2. For each one, call `listWorkflowRuns(repo, WORKFLOW_FILE, { perPage: 20 })`.
    3. Skip runs whose `(github_run_id, run_attempt)` is already stored.
    4. Call `listRunArtifacts` and pick the non-expired `devdigest-result` artifact.
       - Missing → record failed, "no result artifact".
       - `size_in_bytes > 1 MB` → "artifact rejected: too large".
    5. Otherwise call `downloadArtifact(…, MAX_ARCHIVE_BYTES)`, then `extractResultJson`, then `JSON.parse` in try/catch, then `checkArtifact`.
    6. Call `recordCiRun`. The status comes from `deriveRunStatus`, and a rejected run stores no artifact content (AC-38).
    7. Link the local PR by `(repo full_name, pr number)` when it exists. `pr_title` = `run.display_title`.
    8. Any per-installation error goes into `warnings` as "Could not read Actions for `<repo>`: <reason>" (AC-40), and the loop continues.

    **agentOverview**: installations, each with `last_run_status`, `last_activity_at` and `config_changed_since_export` (regenerated manifest hash ≠ stored), plus `ci_fail_on` and the last 20 runs.

    **listRuns**: newest first, limit ≤50, filters `agent_id` / `repo`. `agent` = agent name or null.

    Never log the GitHub token or the artifact contents. Do not add a background job. Append a session entry to `server/insights/INSIGHTS.md`,
    including T1's reported insights.
  - **Module:** server
  - **Type:** backend
  - **Skills to use:** onion-architecture, fastify-best-practices, drizzle-orm-patterns, zod, security, typescript-expert, engineering-insights
  - **Owned paths:** `server/src/modules/ci/**` (new), `server/src/modules/index.ts` (one import line and one entry only), `server/insights/INSIGHTS.md`
  - **Depends-on:** T1
  - **Risk:** high (largest task; security-relevant generator and ingest)
  - **Known gotchas:**
    - Routes stay thin: validate, make one service call, reply. Services never touch `db` directly.
    - Every route declares Zod `params`/`body`/`querystring`/`response`, except the zip route, which sets `reply.type('application/zip')` and `content-disposition`.
    - `SecretsProvider` is the only `process.env` reader, so the runner dir comes from the `import.meta.url` constant or the constructor arg, not env.
    - `ci_installations` has no `workspace_id`, so scope every query through `agents.workspace_id`.
    - The `agent_runs.source` enum is `['local','ci']`.
    - Rate limit is disabled in test mode.
    - A's run-history UI may list `source='ci'` rows. That is not ours to filter.
    - Do not edit `platform/container.ts` (not needed).
    - No Docker in this cloud environment, so `.it.test` suites cannot run here.
  - **Acceptance:**
    - `cd server && pnpm typecheck 2>&1 | grep -c "error TS"` → `9` (baseline only). Server unit suite (command in T1) → all pass.
    - Throwaway check, not committed: `cd server && pnpm exec tsx -e "import {buildWorkflowYaml} from './src/modules/ci/workflow.ts'; const y=buildWorkflowYaml({agentSlug:'sec',version:3,triggers:['opened','synchronize'],postAs:'none'}); const uses=y.match(/uses: .+/g)!; console.log(uses.every(u=>/@[0-9a-f]{40} # v/.test(u)) && uses.length===3, !/pull_request_target/.test(y), /retention-days: 14/.test(y), /timeout-minutes: 15/.test(y), /if: always\(\)/.test(y), /persist-credentials: false/.test(y), !/github\.event\.pull_request\.(title|body|head\.ref)/.test(y), y.startsWith('# DevDigest CI review — workflow v3 — agent: sec'))"` → all `true`.
    - Throwaway: `validateWorkflowText('a: [')` and `validateWorkflowText(generated.replace('pull_request:','pull_request_target:'))` → both return a reason. The generated text → `null`.
    - Throwaway: `slugify('../x')` → `x`. `deriveRunStatus` returns `no_findings` / `succeeded` / `failed` for (0, no gate), (>0, no gate) and (gate tripped).
    - `grep -n "app\.\(get\|post\|put\|patch\|delete\)" server/src/modules/ci/routes.ts | wc -l` → `6`, and none of them takes an artifact/result body (AC-35).
    - `grep -rn "process\.env\|console\.log" server/src/modules/ci` → no hits.
    - `git diff -- server/src/modules/index.ts | grep '^[+-][^+-]' | wc -l` → `2`.

- **T4**
  - **Action:** Build the Export Wizard (AC-1–AC-17, AC-28–AC-30 UI, AC-51 update mode) at
    `client/src/app/agents/[id]/_components/AgentEditor/_components/CiTab/ExportWizard/`, using the existing
    `Modal` (kit) and `ExportWizardSteps`, with `aria-current="step"` on the active step label.
    - Files: `ExportWizard.tsx` (shell and step routing), `useExportWizard.ts` (one `useReducer`: step, repo, triggers, post_as, preview, workflowText, workflowEdited, lastPreviewedConfig, installMethod, result/error), `TargetStep.tsx`, `PreviewStep.tsx`, `ConfigureStep.tsx`, `InstallStep.tsx`, `constants.ts` (targets, trigger defaults), `index.ts` (exports `ExportWizard` + `ExportWizardProps` exactly as in the contract).
    - **Target step:** 4 cards. Circle, Jenkins and CLI get `aria-disabled` + "Coming soon" and are not selectable. The repo select comes from `useActiveRepo().repos`, defaulting to the active repo, or, in update mode, the installations' repos with triggers/post_as prefilled. Continue calls the preview mutation, and a 409 error message is shown inline on Target (AC-4, AC-12).
    - **Preview step:** file list. Runner files are collapsed into "runner — N files, X KB". Only the workflow is in an editable `Textarea` marked "editable"; the others are read-only. The OpenRouter notice comes from `notices`.
    - **Configure step:** 3 trigger toggles (≥1 required to continue), post-as radio cards with the recommended badge and hint, the static secrets checklist (no network call) and the merge-blocking hint. On leaving Configure with a config that differs from the last previewed one: if the workflow was edited, `window.confirm("Regenerate workflow and discard your edits?")`, and on yes re-preview; if not edited, re-preview silently.
    - **Install step:** choose "Open a PR with these files" (calls `/ci/export`) or "Download files as a zip" (`/ci/export.zip` via `fetch` → blob → object-URL download). Send `workflow_contents` = the current text.
      - On success: the PR link plus the `OPENROUTER_API_KEY` reminder (AC-28).
      - On error: show `error.message` and keep the state. A `ci_github_write_failed` error offers the zip option (AC-29).
      - A `workflow_contents` validation error is shown inline (AC-11).
    - Closing the modal resets the reducer and fires no mutation (AC-5). Focus returns to the trigger, if the `Modal` already handles it, and Esc closes.
    - Hooks in `client/src/lib/hooks/ci-export.ts`: `useCiPreview(agentId)`, `useCiExport(agentId)` (invalidates `["ci","agent",agentId]` and `["ci","runs"]`), and `downloadCiZip(agentId, body)`.
    - All strings go under `ci.exportWizard.*` in `client/messages/en/ci.json` (extend, do not rename existing keys).
  - **Module:** client
  - **Type:** ui
  - **Skills to use:** frontend-architecture, next-best-practices, react-best-practices, typescript-expert, security
  - **Owned paths:** `client/src/app/agents/[id]/_components/AgentEditor/_components/CiTab/ExportWizard/**` (new), `client/src/lib/hooks/ci-export.ts` (new), `client/messages/en/ci.json`
  - **Depends-on:** T1
  - **Risk:** medium
  - **Known gotchas:**
    - `@devdigest/shared` is a path alias, not a package.
    - `fetch` is mocked globally in tests.
    - next-intl needs both providers, and strings must never be hardcoded.
    - Do not store derived values in state (e.g. "can continue" is computed).
    - Components stay under 200 lines, so split the steps.
    - The runner bundle in the preview response can be several MB. Never render its contents.
    - Do not edit `hooks/index.ts`, `AgentEditor.tsx`, `nav.ts` or anything under `CiTab/` outside `ExportWizard/` (T5 owns those).
  - **Acceptance:**
    - `cd client && pnpm typecheck` → 0 errors. `cd client && pnpm test` → all pass (baseline 59/59).
    - `grep -rn "export interface ExportWizardProps" client/src/app/agents/[id]/_components/AgentEditor/_components/CiTab/ExportWizard/index.ts` → 1 hit, and its fields match the contract.
    - `grep -rn "pull_request_target\|aria-disabled\|aria-current" client/src/app/agents/[id]/_components/AgentEditor/_components/CiTab/ExportWizard` → `aria-disabled` and `aria-current` are present.
    - `node -e "JSON.parse(require('fs').readFileSync('client/messages/en/ci.json','utf8'))"` → no error.
    - `grep -rnE '>[A-Z][a-z]+ [a-z]+' client/src/app/agents/[id]/_components/AgentEditor/_components/CiTab/ExportWizard/*.tsx` → no hardcoded user-facing sentences in JSX.

### Phase 3 — CI tab, CI Runs page, nav (1 implementer)
- **T5**
  - **Action:**
    - (1) Hooks in `client/src/lib/hooks/ci-runs.ts`:
      - `useCiAgentOverview(agentId)` (`["ci","agent",id]`) and `useCiRuns({agent_id?, repo?})` (`["ci","runs",filters]`).
      - `useCiSync()` (POST `/ci/sync`; on success invalidates `["ci"]` and stores `synced_at`). The page and the CI tab call `sync.mutate()` once on mount, plus a Refresh button. No polling (AC-33, AC-46).
      - "Fail CI on" uses the existing `useUpdateAgent` (`ci_fail_on`).
    - (2) Shared table at `client/src/components/ci-runs-table/` (`CiRunsTable.tsx`, `safeGithubUrl.ts`, `index.ts`):
      - Columns: time, PR (#n + title as plain text), repo, agent (optional via prop; "deleted agent" when null), status/verdict badge with text, critical/warning/suggestion, cost, duration, and an "Actions" link.
      - The link is rendered only when `url.startsWith('https://github.com/')`, with `target="_blank" rel="noopener noreferrer"`. Never use `dangerouslySetInnerHTML` (AC-48).
    - (3) CI Runs page: `client/src/app/ci-runs/page.tsx` (server component) and `_components/CiRunsView.tsx` (client):
      - Header with Refresh, "Syncing…" while pending (rows stay visible), and "last synced <time>".
      - Per-repo warnings from the sync result.
      - Agent filter (`useAgents`) and repo filter (`useActiveRepo().repos`) only (AC-45). Max 50.
      - Empty state with a CTA link to `/agents` (AC-44, AC-47).
    - (4) CI tab at `client/src/app/agents/[id]/_components/AgentEditor/_components/CiTab/` (`CiTab.tsx`, `InstallationsTable.tsx`, `FailOnSelect.tsx`, `index.ts`; **do not touch `ExportWizard/`**):
      - Empty state "Not in CI yet" + "Add to CI" (AC-49).
      - Otherwise "Active in N repos", "Add to CI", "Update CI config", and installation rows (repo, target badge, method, `v<N>`, status = last run status or "PR open — awaiting first run" / "No runs yet", last activity, PR link via `safeGithubUrl`). Show the "Config changed since v<N> — Update CI config to apply" hint when `config_changed_since_export` (AC-50, AC-53).
      - The FailOn select offers Critical / Warning + / Any / Never and saves on change (AC-52).
      - Agent run history uses `CiRunsTable` without the agent column (≤20, AC-54).
      - Open `<ExportWizard agent open onClose installations?>`. Pass `installations` only for "Update CI config" (AC-51).
    - (5) Add `{ key: "ci", labelKey: "editor.tabs.ci", icon: "Workflow" }` to `TABS` in `AgentEditor/constants.ts`, and render `{tab === "ci" && <CiTab agent={agent} />}` in `AgentEditor.tsx`. Add the `editor.tabs.ci` key to `client/messages/en/agents.json`.
    - (6) In `client/src/vendor/ui/nav.ts`, append exactly one group `{ section: "GLOBAL", items: [{ key: "ci-runs", label: "CI Runs", icon: "Workflow", href: "/ci-runs" }] }`. Do not reorder or remove anything.
    - (7) New strings go in `client/messages/en/ciRuns.json`. The existing `ci.runs.*` keys may be read but not edited, because T4 owns `ci.json`.
    - (8) Append a session entry to `client/insights/INSIGHTS.md`, including T4's reported insights.
  - **Module:** client
  - **Type:** ui
  - **Skills to use:** frontend-architecture, next-best-practices, react-best-practices, typescript-expert, security, engineering-insights
  - **Owned paths:** `client/src/lib/hooks/ci-runs.ts` (new), `client/src/components/ci-runs-table/**` (new),
    `client/src/app/ci-runs/**` (new), `client/src/app/agents/[id]/_components/AgentEditor/_components/CiTab/{CiTab.tsx,InstallationsTable.tsx,FailOnSelect.tsx,index.ts}` (new),
    `client/src/app/agents/[id]/_components/AgentEditor/AgentEditor.tsx`, `client/src/app/agents/[id]/_components/AgentEditor/constants.ts`,
    `client/messages/en/agents.json`, `client/messages/en/ciRuns.json` (new), `client/src/vendor/ui/nav.ts`, `client/insights/INSIGHTS.md`
  - **Depends-on:** T1, T4
  - **Risk:** medium
  - **Known gotchas:**
    - `nav.ts` is shared with worktree A, so make one additive block only. B resolves conflicts on rebase.
    - TanStack cache is not persisted.
    - `useEffect` for the mount sync is legitimate (it syncs an external system). Guard it against double-fire in StrictMode, e.g. by checking `sync.isPending` / a ref.
    - `{count && …}` renders `0`, so use `count > 0`.
    - Status must never be conveyed by colour alone.
    - The `AgentEditor.test.tsx` existing test must stay green.
    - Do not edit `ExportWizard/**`, `ci.json` or `hooks/index.ts`.
  - **Acceptance:**
    - `cd client && pnpm typecheck` → 0 errors. `cd client && pnpm test` → all pass (≥59, including `AgentEditor.test.tsx`).
    - `git diff -- client/src/vendor/ui/nav.ts | grep '^-[^-]' | wc -l` → `0` (purely additive). `grep -n '"GLOBAL"\|ci-runs' client/src/vendor/ui/nav.ts` → present.
    - `grep -rn "dangerouslySetInnerHTML" client/src/components/ci-runs-table client/src/app/ci-runs client/src/app/agents/[id]/_components/AgentEditor/_components/CiTab` → no hits.
    - `grep -n "https://github.com/" client/src/components/ci-runs-table/safeGithubUrl.ts` → present.
    - `grep -rn "refetchInterval" client/src/lib/hooks/ci-runs.ts` → no hits (no auto-refresh).
    - Manual (only if the stack is running): `/ci-runs` is reachable from the sidebar GLOBAL → CI Runs, and the agent page has a CI tab.

## Testing strategy
- No new tests in this run (workflow rule). The gate is existing suites + typecheck + the throwaway checks above.
- Server unit (cloud: unset git env first):
  `cd server && env -u GIT_SSL_CAINFO $(env | grep -o '^GIT_CONFIG_[^=]*' | sed 's/^/-u /') pnpm exec vitest run --exclude '**/*.it.test.ts'`
  → baseline 31 files / 268 tests green.
- Server integration: `cd server && pnpm exec vitest run .it.test`. This needs Docker, which is **not available in this
  cloud run**, so it is deferred to local and post-rebase verification.
- Server typecheck: `cd server && pnpm typecheck` → exactly the 9 baseline errors (`run.repo.severity.test.ts`).
- Client: `cd client && pnpm typecheck && pnpm test` → 0 errors, baseline 15 files / 59 tests green.
- Agent-runner: `cd agent-runner && pnpm install --frozen-lockfile` (once) then `npm run typecheck && npm test && npm run build`.
- Contracts sync: `diff <(sed "s/\.js'/'/g" server/src/vendor/shared/contracts/eval-ci.ts) client/src/vendor/shared/contracts/eval-ci.ts`
  → only the pre-existing `ConformanceInput.provider` line.
- reviewer-core: unchanged, and `cd reviewer-core && npm test` must still pass if it is run.
- Isolation from worktree A (plan decision): when running the stack locally, B uses its own database
  (`DATABASE_URL=postgres://devdigest:devdigest@localhost:5432/devdigest_ci` or a second container on 5433) and its own
  ports (API 3101, web 3100). If `scripts/dev.sh` cannot override ports, start `server`/`client` manually.

## Risks & mitigations
- Migration number clash with A (A takes 0012) → after A merges:
  1. `git rebase origin/main`.
  2. On conflict, take A's `meta/_journal.json`.
  3. Delete B's `0012_*.sql` and `meta/0012_snapshot.json`.
  4. Re-run `cd server && pnpm db:generate` (→ `0013_*`) and inspect the SQL again.
  5. Re-run the full verification set.

  If A's attribution added required `agent_runs` columns, fill them in `recordCiRun` with `source='ci'` / the CI run id.
- Shared registries (`nav.ts`, `modules/index.ts`) conflict with A → one-line or one-block additive edits only. B resolves on rebase.
- Pinned action SHAs wrong or invented → fetch them with `gh api …/commits/<tag> --jq .sha` (T3). The plan-verifier re-checks that every
  `uses:` SHA is 40 hex characters and that `gh` confirms it.
- Runner bundle not built → preview returns `ci_runner_missing` (AC-12). The demo checklist runs `cd agent-runner && npm run build` first.
- `pnpm add yaml` fails behind the proxy → see `~/.ccr/README.md`. Never disable TLS. As a fallback, report it as blocked and do not
  vendor code.
- GitHub token lacks the `workflow` scope (writing `.github/workflows/`) → `ci_github_write_failed` with a plain reason + the zip fallback (AC-29).
- Zip bomb / oversized artifact → `size_in_bytes` pre-check, `downloadArtifact` maxBytes, and the reader's check of the central-directory uncompressed size before inflating (AC-41).
- Ingested `source='ci'` runs appear in A's local run-history views → accepted. A can filter by `source` later. Flag it in the PR description.
- T3 is the largest task → its owned paths are internally split into pure files (workflow/manifest/ingest/helpers) plus a thin service/routes, so a
  fix-loop implementer can target one file. Fix loop: ≤2 iterations, ≤2 fix implementers per iteration.
- No new tests → the AC observables are verified only statically and by throwaway checks. Mitigation: plan-verifier traceability, then a later `test-writer` pass.

## Red-flags check
- [x] Every requirement maps to a task (traceability table: AC-1…AC-54 → T1–T5)
- [x] No specification was authored or edited — requirements were taken as input
- [x] Execution mode is recorded and the plan is shaped for it (multi-agent, ≤5 implementers, ≤3 concurrent)
- [x] Dependencies form a DAG (T1 → {T2, T3, T4}; T4 → T5)
- [x] (multi-agent) Concurrent tasks have non-overlapping Owned paths (Phase 2: agent-runner/* vs server/src/modules/ci/** + index.ts + server INSIGHTS vs client ExportWizard/** + ci-export.ts + ci.json)
- [x] Every Acceptance is measurable (commands with expected output)
- [x] Edits to existing shared contracts are explicitly called out (`eval-ci.ts` CI section; `adapters.ts` additive; `triggers` narrowing + default change)
