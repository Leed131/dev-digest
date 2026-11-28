# server — engineering insights

Append-only log of non-obvious findings, written by agents via the
`engineering-insights` skill. Newest entries at the bottom of each section.
Review and prune periodically; stale entries are harmful.

## Non-obvious dependencies

- **2026-11-28** · The PR list's run cost comes from the `run_traces.trace` jsonb (`stats.cost_usd`), read with a single jsonb path so the whole log document is not loaded; traces written before that field existed fall back to `priceBook.estimate(model, tokens)` — evidence: `server/src/modules/pulls/routes.ts:144`, `server/src/modules/pulls/cost.ts:24`
- **2026-11-28** · Run cost has three readers with one rule — only `status = 'done'` runs expose a price: the PR list filters done runs, `runUsageByIds` skips non-done runs for review DTOs, and `listRunsForPull` nulls `cost_usd` for failed/cancelled/running rows; keep the rule in all three when adding a reader — evidence: `server/src/modules/reviews/repository/run.repo.ts:62`, `server/src/modules/pulls/routes.ts:147`
- **2026-11-28** · Supersedes 2026-11-28 entry on the PR list cost source: the list now reads `agent_runs.cost_usd` (no `run_traces` join); `run_traces.trace.stats.cost_usd` is still written for the trace drawer, and token-based `priceBook.estimate` remains the fallback for pre-cost runs — evidence: `server/src/modules/pulls/routes.ts:144`, `server/src/modules/pulls/cost.ts:24`
- **2026-11-28** · `GET /repos/:id/pulls` returns `findings` (non-dismissed counts per severity across ALL runs of the PR, like `total_cost_usd`), while `score` is the LATEST review only; the client FINDINGS column relies on these semantics — evidence: `server/src/modules/pulls/routes.ts:155`
- **2026-11-28** · A skill reaches the prompt only when BOTH `agent_skills.enabled` (per agent) and `skills.enabled` (global) are true; `promptSkills()` is the single filter used by the run executor, the agent card count uses the same rule — evidence: `server/src/modules/agents/repository.ts:214`
- **2026-11-28** · `agent_runs` / `run_traces` reads by run id must check `agent_runs.workspace_id` (run_traces has no workspace column, so join through agent_runs); the SSE route checks ownership via `ReviewService.assertRunInWorkspace` before opening the stream, because the in-memory RunBus is not tenant-aware — evidence: `server/src/modules/reviews/routes.ts:55`
- **2026-11-28** · Supersedes 2026-11-28 entries citing `pulls/routes.ts` for the PR list cost/findings/score: that logic now lives in `PullsService.listForRepo` + `PullsRepository` (doneRunUsage, openFindingSeverities, reviewScores); the semantics are unchanged — evidence: `server/src/modules/pulls/service.ts:119`, `server/src/modules/pulls/repository.ts:93`
- **2026-11-28** · Polling and the PR list share ONE upsert (`PullsService.syncFromGitHub`, reached from polling as `container.pulls`); the old polling copy had drifted and never set `opened_at`. Put PR import changes in `pulls/helpers.ts` `toPullInsert`, never in a second copy — evidence: `server/src/modules/polling/service.ts:25`, `server/src/modules/pulls/helpers.ts:41`

## Fixes & gotchas

- **2026-11-28** · Integration tests (`*.it.test.ts`) skip silently ("7 skipped") when the Docker daemon is not running, even if the `docker` CLI exists; start `dockerd` (or Docker Desktop) and re-run, a skip is not a pass — evidence: `server/test/helpers/pg.ts:23`
- **2026-11-28** · `test/git-adapter-safety.test.ts` fails in sandboxes that inject `GIT_SSL_CAINFO` / `GIT_CONFIG_*` (simple-git's env guard rejects them); it fails identically on untouched `main`, so treat it as environmental, not a regression — evidence: `server/test/git-adapter-safety.test.ts:62`, `server/src/adapters/git/simple-git.ts:47`

- **2026-11-28** · On Windows `pnpm db:migrate` / `pnpm db:seed` exit 0 but do NOTHING: the entry-point guard compares `import.meta.url` with `file://${process.argv[1]}`, which never matches a `C:\…` path, so tables are never created; call `runMigrations()` / `seed()` directly or fix the guard with `pathToFileURL(process.argv[1]).href` — evidence: `server/src/db/migrate.ts:37`, `server/src/db/seed.ts:227`
- **2026-11-28** · The persisted run log is a SNAPSHOT taken when the trace object is built (`runLog.logFor(runId)`); any `runLog.*` call after that reaches only the live SSE stream and stdout, never the trace drawer's log tab — emit lines before building the trace — evidence: `server/src/modules/reviews/run-executor.ts:291`
- **2026-11-28** · Supersedes 2026-11-28 entry on Windows `db:migrate`/`db:seed`: both CLIs now use `isEntrypoint(import.meta.url)`, which builds the URL with `pathToFileURL`; reuse it for any new `tsx` CLI script instead of comparing with `file://${process.argv[1]}` — evidence: `server/src/db/entrypoint.ts:14`, `server/src/db/migrate.ts:38`
- **2026-11-28** · drizzle-kit `db:generate` writes only DDL; a data backfill can be appended to the newly generated `.sql` after a `--> statement-breakpoint` line and still runs inside `db:migrate` — verified on a pgvector container (done run backfilled, failed run and null jsonb cost left NULL) — evidence: `server/src/db/migrations/0010_gorgeous_legion.sql:2`
- **2026-11-28** · Imported skills are forced to `enabled: false` in the service even if the client sends `enabled: true`; the import preview route stores nothing, so 'saved only after confirm' is enforced by having two separate requests — evidence: `server/src/modules/skills/service.ts:62`
- **2026-11-28** · To test cross-workspace access, override `auth` in `ContainerOverrides` with a fixed AuthProvider for workspace B (there is no workspace header; LocalNoAuthProvider always returns the seeded default), and build the apps BEFORE inserting 'running' agent_runs, because `buildApp` reaps them to 'failed' on boot — evidence: `server/test/workspace-isolation.it.test.ts:63`, `server/src/app.ts:82`
- **2026-11-28** · Repo helpers that take `db: Db` (PostgresJsDatabase) cannot receive a `tx`; type them `DbExecutor` (`PgDatabase<PostgresJsQueryResultHKT, typeof schema>`), which both the root client and a transaction satisfy, to compose them inside `db.transaction` — evidence: `server/src/db/client.ts:17`, `server/src/modules/reviews/repository.ts:202`

## Measured facts

- **2026-11-28** · Server unit lane: 22 files / 181 tests in ~5 s; `test/reviews.it.test.ts` with a testcontainers Postgres ~13 s — evidence: `pnpm exec vitest run --exclude '**/*.it.test.ts'`, `pnpm exec vitest run test/reviews.it.test.ts`

- **2026-11-28** · First real review run on PR #1 with `deepseek/deepseek-v4-flash` via OpenRouter: 16,181 tokens in / 1,214 out, $0.0017, 15.3 s, 4 findings (4/4 grounded); the repo map block alone was ~1,500 tokens — evidence: run trace of PR #1, log line "repo map: 1500 token(s) attached"
- **2026-11-28** · Skills feature: server unit 26 files / 203 tests (2 known git-adapter env failures), integration 7 files / 34 tests in ~16 s with Docker; seed skill bodies are 90–270 tiktoken tokens each — evidence: `pnpm exec vitest run .it.test`, `server/src/db/seed-prompts.ts:1`
- **2026-11-28** · After the Phase 2 layering refactor: server unit 28 files / 216 tests (2 known git-adapter env failures), integration 9 files / 46 tests with Docker — evidence: `pnpm exec vitest run --exclude '**/*.it.test.ts'`, `pnpm exec vitest run .it.test`

## Surprises

- **2026-11-28** · reviewer-core already summed the run's `costUsd` over all model calls, but the executor destructured only tokens and dropped the cost, so it was never persisted or logged; it is now written to `trace.stats.cost_usd` and a `Usage: … cost $X` log line — evidence: `reviewer-core/src/review/run.ts:184`, `server/src/modules/reviews/run-executor.ts:277`
- **2026-11-28** · A PR's "latest run" for cost is the newest `agent_runs` row with `status='done'`; with "Run all agents" each agent is a separate run, so the badge shows the last agent's cost, not the batch sum — evidence: `server/src/modules/pulls/routes.ts:148`
- **2026-11-28** · `agent_runs.cost_usd` is not new: it existed in `0000_init` and was dropped by `0009`; re-adding it needs a NEW generated migration (`0010`), and runs from the jsonb era only get a cost through the backfill `UPDATE` appended to that new file — evidence: `server/src/db/migrations/0009_complex_runaways.sql:1`, `server/src/db/migrations/0010_gorgeous_legion.sql:4`
- **2026-11-28** · `test/reviews.it.test.ts` still asserted `last_run_cost_usd` after PR #11 renamed it to `total_cost_usd`; it went unnoticed because the .it suite silently skips without Docker — run `dockerd` before trusting a green server run — evidence: `server/test/reviews.it.test.ts:225`
- **2026-11-28** · The hand-written zip reader trusted offsets from the archive, so a crafted `.zip` raised a `RangeError` (HTTP 500) instead of a `ValidationError` (400); every offset read from an uploaded file needs a bounds check, and `inflateRawSync` errors must be mapped too — evidence: `server/src/modules/skills/import.ts:81`
- **2026-11-28** · `skill_versions` has PK `(skill_id, version)`; the old read-then-write bump with `onConflictDoNothing()` could silently lose a snapshot on concurrent edits. Now `version = version + 1` in SQL plus the snapshot in one transaction, and a conflict is an error, not a no-op — evidence: `server/src/modules/skills/repository.ts:79`
- **2026-11-28** · `GET /pulls/:id` swallowed ANY error in its try block, including a failed `pr_files`/`pr_commits` insert after the delete, so a bad GitHub payload silently wiped the persisted files and the fallback served an empty diff; `replaceDetail` now runs in one transaction and the fallback serves the old detail — evidence: `server/src/modules/pulls/repository.ts:138`, `server/test/pulls-sync.it.test.ts:62`

- **2026-11-28 · Renaming/splitting a seed skill needs an explicit cleanup step.**
  `seed()` only appends skills created in the current run to agents that already
  have links (`createdNow`), so an old combined skill stays linked next to its
  replacements. `replacedSeedSkills` in `src/db/seed.ts` switches the old link
  off (`agent_skills.enabled = false`) instead of deleting it. Test:
  `test/skills.it.test.ts` "re-seeding an older DB switches off…".
- **2026-11-28** · `MockGitClient.readFile` returns `''` for an unknown path instead of throwing, so code that probes optional files (configs) must skip empty content, not rely on a catch — otherwise every missing config reaches the prompt as an empty block — evidence: `server/src/adapters/mocks.ts:293`, `server/src/modules/conventions/service.ts`
- **2026-11-28** · Zod body validation in this API answers **422** (`ValidationError`), not 400; a route test that expects 400 for a bad body fails — evidence: `server/src/platform/errors.ts:25`, `server/test/conventions.it.test.ts`
- **2026-11-28** · Adding a column and dropping another in the same table makes `drizzle-kit generate` stop and ask "renamed or created?" (interactive). The starter `conventions.accepted` was kept and mirrored from the new `status` to keep generation non-interactive — evidence: `server/src/db/schema/knowledge.ts:41`, `server/src/db/migrations/0012_numerous_cerebro.sql`
