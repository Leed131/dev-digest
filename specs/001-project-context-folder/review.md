# Review: 001 Project Context Folder

Pipeline stage 4 (`/run-plan` step 2): `test-writer` ∥ `architecture-reviewer`,
both on Sonnet, run in parallel (2 agents) on 2026-12-05.

## Architecture review — PASS

0 BLOCKER · 0 MAJOR · 2 MINOR (both fixed in `69d6074`).

| # | Severity | Where | Finding | Fix |
|---|---|---|---|---|
| 1 | MINOR | `server/src/modules/reviews/run-executor.ts:13` | `reviews` imported the type `PathSource` from another module's internal `helpers.ts` (onion rule: cross-module access via the container / public surface) | `PathSource` is re-exported from `project-context/service.ts`; the executor imports it from there |
| 2 | MINOR | `server/src/modules/project-context/routes.ts:20` | the route built its own `ProjectContextService` next to `container.projectContext` (two instances) | the route uses `app.container.projectContext` |

Checked and OK: thin routes; Drizzle only in `repository.ts`; every query
workspace-scoped; git only through the `GitClient` port (`resolveBranch`,
`listFilesAt`, `readFileAt` at a sha — no working-tree reads, symlinks and
non-blobs excluded, `isSafeDocPath` / `isSafeBranchName` before git);
snake_case DTOs; no document text in logs; reviewer-core pure, every document
in `wrapUntrusted('project-context:<sanitised path>')`, `INJECTION_GUARD`
unchanged; contracts byte-identical in both vendored copies; migration 0014
generated; no lockfile or dependency changes; client placement, hooks and i18n
per `client-ui-architecture`.

## Tests — all green, derived from the spec's AC

| Module | New tests | Result |
|---|---|---|
| reviewer-core | `test/prompt-project-context.test.ts` (14, `AC-n:` names) | 93/93 |
| server | helpers, routes `.it`, run `.it`, `project-context-ac.test.ts` (19), `project-context-ac.it.test.ts` (7), `git-resolve-list.test.ts` (7) | project-context suites 44/44 (Docker on) |
| client | `ProjectContextList`, `ContextTab`, `SkillContextSection`, `RunTraceDrawer`, `AgentEditor` (+23) | 219/219 |

Known environmental failures in the cloud sandbox (not regressions):
`git-adapter-safety.test.ts` and the real-git cases of `git-resolve-list.test.ts`
fail when the sandbox injects `GIT_CONFIG_*`; they pass with those variables
unset (`server/INSIGHTS.md`).

Not covered automatically: **AC-21** (the reviewer cites the document) needs a
real LLM — manual demo; the mock-LLM test proves the model receives the
path-labelled invariant and the violating diff line. **AC-19** checks that
`resolveBranch(pull.base)` is called; the mock ignores the ref on read.
