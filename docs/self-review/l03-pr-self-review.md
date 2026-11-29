# pr-self-review — L03 branch (subagents + Intent Layer + prompt logging)

Date: 2026-11-29. Branch `claude/project-thread-jpddnl` vs `origin/main` — 82 files.

## Routing
| Surface | Files | Skills applied |
|---|---|---|
| harness `.claude/agents`, `.claude/hooks` | 11 | English-only, valid YAML frontmatter |
| reviewer-core | 8 | server-onion-architecture (purity), typescript-expert |
| server | 30 | server-onion-architecture, fastify-best-practices, drizzle-orm-patterns, postgresql-table-design |
| contracts (`vendor/shared`, both copies) | 12 | zod — both copies changed together |
| migrations | 3 | new generated `0013` only, add-only |
| client | 18 | client-ui-architecture, react-best-practices |

Independent reviews already run on this branch: `architecture-reviewer` (2 MAJOR fixed in dade4d3, 2 MINOR documented as deviations in `server/specs/intent-layer.md`) and `plan-verifier` (29 PASS / 0 PARTIAL / 0 MISSING).

## Findings: 0 CRITICAL · 3 WARNING · 1 SUGGESTION
- [WARNING] `reviewer-core/src/intent/classify.ts`, `review/scope.ts`, `server/src/modules/intent/*`, `server/src/platform/{redact,prompt-log}.ts`, `IntentCard` — no tests yet (deliberate for this iteration; test plan in `server/specs/intent-layer.md` and the logging plan is for `test-writer`).
- [WARNING] `server/src/modules/intent/sources.ts` — spec files are read at the PR head SHA, but nothing fetches the PR head into the clone (`fetchPullHead` unused), so linked specs in the same repo are often reported as `unavailable`. Honest (goes to `missing_context`), but reduces usefulness. Follow-up.
- [WARNING] `.claude/agents/*.md` frontmatter `hooks:` — enforcement of agent-guard depends on Claude Code loading subagent frontmatter hooks; verify after a session restart (`/agents`).
- [SUGGESTION] `server/src/modules/intent/repository.ts:30-44` — duplicated workspace-scoped pull/repo lookups (documented deviation).

## Gates
reviewer-core typecheck ✓ · unit 71/71 ✓ · server typecheck ✓ · server unit 230/232 (2 failures in `test/git-adapter-safety.test.ts`, identical on `main` before this branch — environment: token clone test) · client typecheck ✓ · client 161/161 ✓ · e2e not touched.

## Verdict: READY
