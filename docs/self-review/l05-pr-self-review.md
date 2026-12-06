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

## Follow-up review — 2026-12-06: Onboarding tour Markdown + file counts

Diff: `TourSections` renders architecture prose with the shared `Markdown` (was a backtick-only splitter), `normalizeProse` helper, header/caption counts (`TourHeader`, `TourNotices`, `onboarding.json`), one prompt line in `onboarding.system.md`, tests, client INSIGHTS.

| Surface | Skills applied | Result |
|---|---|---|
| client tour components + helpers | client-ui-architecture (helper stays in the route's `helpers.ts`, strings in `messages/en`), react-best-practices | OK |
| untrusted LLM text in the DOM | security | OK — `@devdigest/ui` `Markdown` (react-markdown, no raw HTML, `safeUrlTransform`, images inert) is the hardened renderer already used for findings and context docs |
| server prompt | — | text only; onboarding + prompt tests 51/51 (Postgres `.it` ran) |

Findings: 0 CRITICAL · 0 WARNING · 1 SUGGESTION (`normalizeProse` only splits bullets that start with bold `**`; plain ` - item` runs stay inline — acceptable, the prompt now asks for line breaks).

Gates: client typecheck ✓ · client 332/332 ✓ · server onboarding/prompt 51/51 ✓.

Verdict: READY

## Follow-up review — 2026-12-06: Project Context demo screenshots

Diff: `docs/l05/ac21/README.md` rewritten as a 4-step story; two screenshots added (`0-project-context-page.png`, `0b-agent-context-attached.png`), cropped to the DevDigest window (no desktop, chats or bookmarks). Docs only, English, no code or contracts touched; gates unchanged since the previous follow-up (client 332/332, server 51/51 onboarding/prompt, CI green on 9882428).

Findings: 0 CRITICAL · 0 WARNING · 0 SUGGESTION. Verdict: READY

Follow-up 2026-12-06 (later): step-1 screenshot replaced with the post-sync capture (31 files, `architecture-invariants.md` selected, "Used by 1 agent"), cropped to the DevDigest window; caption updated. Docs only — 0 CRITICAL. Verdict: READY
