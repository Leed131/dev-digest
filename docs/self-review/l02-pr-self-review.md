# pr-self-review run over the L02 changes (PR #18 + #19)

- **Date:** 2026-11-28
- **How it was invoked:** manually, as `/pr-self-review`. The skill has
  `disable-model-invocation: true`, so the model never runs it on its own.
- **Scope:** `3772af0..72f8ee7`, the main branch before PR #18 up to the merge of PR #19.
  102 files changed in all (51 client, 31 server, 3 reviewer-core, the rest docs and skills).

## Routing used

```
client   (51 files) → client-ui-architecture, react-best-practices, react-testing-library (+ next-best-practices: skills/page.tsx)
server   (31 files) → server-onion-architecture, fastify-best-practices, drizzle-orm-patterns (+ postgresql-table-design: db/schema changed)
contracts (4 files) → zod; both vendored copies changed together ✓
engine   (3 files, AGENTS.md/CLAUDE.md/docs only) → no code to route
migrations          → only the new 0011 was added; old ones untouched ✓
harness  (AGENTS.md, CLAUDE.md, .claude/skills) → English-only ✓, frontmatter valid ✓
```

## Findings: 0 CRITICAL · 5 WARNING · 6 SUGGESTION

| # | Sev | Where | Rule (skill) | Status |
|---|---|---|---|---|
| 1 | WARNING | `server/src/modules/skills/import.ts` `readZipEntry` | Untrusted input must fail as a validation error (server-onion-architecture §2.7, fastify-best-practices error handling). A crafted zip offset raised a RangeError, which returned 500. | fixed: bounds checks + inflate errors mapped to 400, with a test |
| 2 | WARNING | `server/src/modules/skills/repository.ts` insert/update | Multi-statement writes go in a transaction (drizzle-orm-patterns). A read-then-write version bump plus `onConflictDoNothing` could silently lose a snapshot. | fixed: one transaction, `version + 1` in SQL |
| 3 | WARNING | `client/.../SkillsTab/SkillsTab.tsx` | Optimistic state must roll back on error (react-best-practices). A failed save left the unsaved order on screen. Moving rows while filtered swapped them with hidden rows. | fixed: `onError` rebuilds from server data; reorder off while filtering; 2 tests |
| 4 | WARNING | `client/.../SkillCard/SkillCard.tsx` | A11y: clickable `div` had no keyboard access, and the switch had no accessible name (react-best-practices). | fixed: `role="button"`, Enter/Space, `<label>` for the switch; test |
| 5 | WARNING | `CreateSkillModal` | New behaviour has a colocated test (client-ui-architecture checklist). | fixed: `CreateSkillModal.test.tsx` |
| 6 | SUGGESTION | `CreateSkillModal.tsx` | Styles go in `styles.ts` (client-ui-architecture §2). | fixed |
| 7 | SUGGESTION | `skills/import.ts` | Literal invisible characters in the source regex were unreadable in review. | fixed: `\u` escapes |
| 8 | SUGGESTION | `skills/import.ts` | Duplicated the type list instead of using the Zod enum (zod). | fixed: `SkillType.safeParse` |
| 9 | SUGGESTION | `skills/repository.ts` `listVersions` | Dead code (no callers). | removed |
| 10 | SUGGESTION | `skills/helpers.ts`, `run-executor.ts` | Stale comment ("prompt block") and a course reference ("L02 —") in production code. | fixed |
| 11 | SUGGESTION | `SkillsView` | No colocated test for the page view (router + list + editor). | open: covered by the child tests and the e2e flow; not added |

Checked and fine:
- `page.tsx` is thin and logic sits in views and hooks.
- No `fetch` in components.
- Routes call only services.
- Every new query filters by `workspaceId`.
- DTOs are snake_case.
- Imported skills are sanitised and saved disabled.

## Gates

Before the fixes:
- server unit 201/203
- client 107/107

After the fixes:

| Check | Result |
|---|---|
| server typecheck | ✓ |
| server unit | 202/204 ✓ (2 known `git-adapter-safety` sandbox failures, not related) |
| server integration (skills, agents, reviews) | 19/19 ✓ |
| client typecheck | ✓ |
| client tests | 111/111 ✓ |

Verdict: **READY**
