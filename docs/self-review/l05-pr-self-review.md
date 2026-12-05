# pr-self-review — L05 branch (SDD agents + Project Context Folder + Onboarding Generator)

Date: 2026-12-05. Branch `claude/project-thread-fvo0rk` vs `origin/main` — 176 files.

## Routing
| Surface | Files | Skills applied |
|---|---|---|
| harness `.claude/agents`, `.claude/hooks`, `.claude/skills` | 14 | English-only, valid YAML frontmatter, fail-closed hook profiles |
| reviewer-core | 5 | server-onion-architecture (purity), typescript-expert |
| server (modules, adapters, prompts) | 40 | server-onion-architecture, fastify-best-practices, security (untrusted context, secret redaction) |
| server/db (schema + generated `0014`) | 5 | drizzle-orm-patterns, postgresql-table-design — add-only, existing migrations untouched |
| contracts (`vendor/shared`, both copies) | 10 | zod — both copies changed together |
| client | 88 | client-ui-architecture, react-best-practices, next-best-practices |
| specs / docs / AGENTS.md | 14 | English-only, SDD layout `specs/<date>-<feature>/` |

Independent reviews already run on this branch: architecture-reviewer (fix loop, both features), cross-model plan review (Onboarding), plan-verifier — Project Context 30 PASS / AC-21 PARTIAL (manual real-LLM demo), Onboarding 32 PASS / AC-32 PARTIAL (manual OSS demo).

## Findings: 0 CRITICAL · 3 WARNING · 5 SUGGESTION
- [WARNING] `.claude/hooks/agent-guard.mjs` (`spec` profile) and `.claude/skills/workflow-retro/scripts/retro.mjs` have no automated tests in CI; retro.mjs was checked against a synthetic transcript fixture only.
- [WARNING] `server/src/modules/onboarding/service.ts` — generate coalescing (`inflight` map) is per-process; with several API instances two concurrent clicks could still make two LLM calls. Fine for the local-first single-process deployment.
- [WARNING] Project Context view page `?view=shared` is a presentation filter, not access control (all docs are workspace-scoped already).
- [SUGGESTION] ×5 — 2 applied in the self-review commit (JSDoc placement on `RunContextDoc` in `project-context/service.ts`; indentation in `OnboardingTourView.tsx`), 3 cosmetic naming/comment notes left as-is.

## Gates
reviewer-core typecheck ✓ · unit 93/93 ✓ · server typecheck ✓ · server unit + `.it` 430/430 ✓ (Docker Postgres up; `GIT_CONFIG_*`/`GIT_SSL_CAINFO` of the cloud sandbox unset) · client typecheck ✓ · client 256/256 ✓ · e2e, mcp not touched.

## Verdict: READY
