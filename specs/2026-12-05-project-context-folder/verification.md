# Verification Matrix: 001 Project Context Folder

Final SDD step — `plan-verifier` (Sonnet, read-only), 2026-12-05, branch
`claude/project-thread-fvo0rk` vs `main`. Test abbreviations: `s/` =
`server/test/`, `rc/` = `reviewer-core/test/`; ac = `project-context-ac`,
run = `project-context-run.it`, pc = `project-context.it`, PCL =
`ProjectContextList.test.tsx`.

## Matrix AC → task → test → commit

| AC | Criterion (short) | Tasks | Tests | Commits | Status | Gap |
|---|---|---|---|---|---|---|
| AC-1 | Recursive `.md` listing, default glob | T4, T5, T6 | helpers, ac "AC-1", pc, `git-resolve-list` | 39b6a43, 8d78b65, bab6d65, 1ad22cf | PASS | |
| AC-2 | Configured globs replace the default | T5 | ac "AC-2", helpers | 8d78b65, 1ad22cf | PASS | |
| AC-3 | Path, folder, type, tokens per doc | T2, T5, T6, T8 | pc, ac "AC-3", PCL | a4367e2, 8d78b65, bab6d65, da60f90 | PASS | |
| AC-4 | Filter by path | T8 | PCL "filters by path text" | da60f90 | PASS | |
| AC-5 | Read-only markdown preview | T6, T8 | pc, PCL "opens a markdown preview" | bab6d65, da60f90 | PASS | |
| AC-6 | Store paths, not text | T3, T6, T9 | pc, ContextTab | 2b2505c, bab6d65, 1be09f9 | PASS | |
| AC-7 | Reorder and keep order | T6, T8, T9 | pc, PCL "reorders…" | bab6d65, da60f90, 1be09f9 | PASS | |
| AC-8 | Skill "Project context to use" | T3, T6, T10 | pc, SkillContextSection | 2b2505c, bab6d65, 3acc0c0 | PASS | |
| AC-9 | Docs under `## Project context` | T1, T7 | rc/prompt-project-context, run | 6b75c5f, 18c6b98 | PASS | |
| AC-10 | Agent docs first, then skill docs | T1, T5, T7 | ac "AC-10", run, rc | 8d78b65, 18c6b98 | PASS | |
| AC-11 | Untrusted wrapper + path label + guard | T1 | rc "AC-11", ac.it "AC-11" | 6b75c5f, 1ad22cf | PASS | |
| AC-12 | Closing delimiter neutralised | T1 | rc "AC-12", ac.it "AC-12" | 6b75c5f, 1ad22cf | PASS | |
| AC-13 | No docs → identical prompt | T1, T7 | rc "AC-13", ac.it "AC-13" | 6b75c5f, 18c6b98, 1ad22cf | PASS | |
| AC-14 | No extra LLM call | T7 | ac "AC-14", run | 18c6b98, 1ad22cf | PASS | |
| AC-15 | `specs_read` in trace, label, block order | T1, T2, T7, T11 | run, rc, RunTraceDrawer | a4367e2, 6b75c5f, 18c6b98, 850a4dc | PASS | |
| AC-16 | Unreadable doc: omit, warn, unavailable | T7, T11 | run, ac "AC-16", RunTraceDrawer | 18c6b98, 850a4dc | PASS | |
| AC-17 | 4,000-token truncation + marker | T5, T7 | ac / ac.it "AC-17", helpers | 8d78b65, 1ad22cf | PASS | |
| AC-18 | Truncation recorded (should) | T5, T7, T11 | ac / ac.it "AC-18", RunTraceDrawer | 8d78b65, 18c6b98, 850a4dc | PASS | |
| AC-19 | Read at base branch tip | T4, T7 | run "(AC-19)", `git-resolve-list` | 39b6a43, 18c6b98 | PASS | |
| AC-20 | Repo-relative paths, workspace-wide agent | T7 | ac / ac.it "AC-20" | 18c6b98, 1ad22cf | PASS | |
| AC-21 | Reviewer cites the invariant document | manual | ac.it "AC-21 (prerequisite)" + manual demo | PR #52, PR #53 | PASS | 2026-12-06 real LLM (deepseek-v4-flash): CRITICAL at `server/src/modules/repos/routes.ts:37-47` cites INV-1; trace Specs read `docs/architecture-invariants.md · 343 tok` — `docs/l05/ac21/` |
| AC-22 | Inherited rows (should) | T6, T9 | pc, ContextTab, PCL | bab6d65, 1be09f9 | PASS | |
| AC-23 | `used_by` count (should) | T6, T8 | pc, PCL | bab6d65, da60f90 | PASS | |
| AC-24 | Count + token total (should) | T8, T9 | PCL, ContextTab | da60f90, 1be09f9 | PASS | |
| AC-25 | Duplicate injected once | T5, T7 | ac "AC-25", run | 8d78b65, 18c6b98 | PASS | |
| AC-26 | 12,000-token total cap | T5, T7 | ac / ac.it "AC-26", rc | 8d78b65, 1ad22cf | PASS | |
| AC-27 | Absent path = unavailable | T7 | ac / ac.it "AC-27", run | 18c6b98, 1ad22cf | PASS | |
| AC-28 | Project Context page: list + preview | T12 | `ProjectContextView.test.tsx` "AC-28" ×2 | 49eb672 | PASS | (amendment, verified by orchestrator: client 224/224) |
| AC-29 | Page is view-only | T12 | "AC-29" | 49eb672 | PASS | |
| AC-30 | "Used by N agents" (should) | T12 | "AC-30" | 49eb672 | PASS | |
| AC-31 | Footer "N files · X tokens total" (should) | T12 | "AC-31" | 49eb672 | PASS | |

## Open rows (block merge)

None. AC-21 closed by the manual demo (2026-12-06):
`docs/architecture-invariants.md` (INV-1) merged to `main` in PR #52 and
attached in the General Reviewer's Context tab; review of the violating demo
PR #53 (deepseek/deepseek-v4-flash, $0.0003, one LLM call) returned a CRITICAL
finding at `server/src/modules/repos/routes.ts:37-47` that cites INV-1; the
trace shows Specs read `docs/architecture-invariants.md · 343 tok`.
Note: the finding cites the document by its rule ID ("architecture invariant
INV-1") rather than the literal file path; INV-1 exists only in that document,
which is the single entry in Specs read, so the citation is unambiguous.
Screenshots: [finding](../../docs/l05/ac21/1-finding-inv1.png),
[trace](../../docs/l05/ac21/2-trace-specs-read.png).

## Verification commands

| Command | Result |
|---|---|
| `cd reviewer-core && npm run typecheck && npm test` | clean; 93/93 |
| `cd server && pnpm typecheck` | clean |
| `cd server && pnpm exec vitest run` (Docker on, `GIT_CONFIG_*` unset) | 388 passed, 1 failed, 0 skipped — the failure is `git-adapter-safety.test.ts` blocked by the sandbox's injected `GIT_SSL_CAINFO` (file not in the diff; documented in `server/INSIGHTS.md`) |
| `cd client && pnpm typecheck && pnpm test` | clean; 219/219 |

## Out-of-plan changes

- One-line fixture adaptations in `server/test/contracts.test.ts`,
  `prompt-callers.test.ts`, `prompt-structured.test.ts` (follow T1/T2).
- INSIGHTS entries (e3ecd9f, 757f4f2) and `docs/agent-prompts/README.md` block order (T1).
- Review fix 69d6074 (two MINOR architecture findings).

## Verdict

COMPLETE — 31 PASS / 0 PARTIAL / 0 MISSING (incl. amendment AC-28–AC-31; AC-21 by manual demo 2026-12-06).
