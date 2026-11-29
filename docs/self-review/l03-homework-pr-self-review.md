# pr-self-review — L03 homework (Smart Diff)

Date: 2026-11-29. Branch `claude/project-thread-jpddnl` vs `origin/main`.

## Routing
| Surface | Skills applied |
|---|---|
| server (`modules/smart-diff`, tests) | server-onion-architecture, fastify-best-practices, drizzle-orm-patterns |
| contracts (`brief.ts`, both copies) | zod — byte-identical |
| client (DiffTab, diff-viewer, hooks, i18n, tests) | client-ui-architecture, react-best-practices, react-testing-library |

Independent reviews: `architecture-reviewer` (1 MAJOR hard-coded string + 2 MINOR — all fixed in the second commit) and `plan-verifier` (29 PASS / 7 PARTIAL / 0 MISSING; PARTIALs were the missing visible label and missing test proof — label added, 5 DiffTab tests added).

## Findings: 0 CRITICAL · 2 WARNING · 1 SUGGESTION
- [WARNING] `PrDetailView.tsx` run-settled `refreshRuns()` effect has no test (needs ~6 hook mocks).
- [WARNING] no Docker `.it` test for `GET /pulls/:id/smart-diff` (pure helpers and classifier are unit-tested).
- [SUGGESTION] the "latest findings" rule is mirrored on server and client (commented in both helpers).

## Gates
server typecheck ✓ · server unit 277/279 (2 known `git-adapter-safety` env failures, same on main) · smart-diff tests 47/47 · client typecheck ✓ · client 177/177 · reviewer-core untouched.
Manual check: local stack with seed data; `GET /pulls/:id/smart-diff` returns grouped files with `finding_lines`; Files changed renders groups, counter, file dots and unanchored findings (screenshot `docs/l03/smart-diff-seeded-pr.png`).

## Verdict: READY
