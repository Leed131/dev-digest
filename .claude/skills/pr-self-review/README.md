# pr-self-review (v2.0.0)

This is a local review that runs before a PR is opened. It routes the branch
diff to the skills that own each surface, reports findings in the course
format (`[SEVERITY] path:line — rule (skill) — fix`), and records a verdict
that a deterministic hook enforces.

## Why a hook and not just a skill

A skill is a suggestion: the model may not load it (under-triggering), or may
skip it when it is focused on the goal. A `PreToolUse` hook runs without the
model, every time. So the skill does the thinking and the hook makes it
mandatory. This is the split from L01 and L02: always-on rules go in
CLAUDE.md, on-demand knowledge goes in skills, and anything that must happen
every time goes in hooks.

## How the gate works

1. `/pr-self-review` ends with
   `node .claude/hooks/self-review-gate.mjs record --verdict READY|FIX_FIRST --critical N`.
   This writes `.devdigest/cache/self-review.json`, which is gitignored.
2. The stored fingerprint is a SHA-256 hash of the diff between the
   merge-base with `origin/main` and the working tree, including untracked
   files. It is built in a temporary git index, so the real index is not
   touched. Committing does not change it, but any edit does.
3. On `gh pr create`, `gh pr merge`, `git push`, `mcp__github__create_pull_request`
   or `mcp__github__merge_pull_request`, the hook blocks (exit 2) when:
   - no verdict is recorded,
   - the diff changed since the review, or
   - the verdict is not `READY` with 0 CRITICAL.

Blocking a merge on github.com itself needs a required status check in CI.
This gate covers the local agent flow.

## Routing (surface → skills)

| Surface | Skills |
|---|---|
| `client/` | client-ui-architecture → react-best-practices → react-testing-library (+ next-best-practices for `page.tsx` / `layout.tsx`) |
| `server/` | server-onion-architecture → fastify-best-practices → drizzle-orm-patterns (+ postgresql-table-design for `db/schema/`) |
| `reviewer-core/` | server-onion-architecture (purity) → typescript-expert |
| `*/vendor/shared/` | zod; both copies must change together |
| migrations | only new generated files |
| harness files | English only, valid frontmatter |

## Ideas that made it practical

- Severity rubric from L01: CRITICAL, WARNING, SUGGESTION.
- Only findings backed by a skill rule or a real bug.
- Fast gates only (typecheck + unit tests of the touched modules).
- The report is pasted into the PR body.

## Changelog

- **2.0.0** (2026-11-28):
  - Reviews the branch diff instead of only uncommitted changes.
  - Records a verdict.
  - Adds the `PreToolUse` gate that blocks PR create, push and merge while a
    CRITICAL finding remains.
- **1.0.0** (2026-11-28): manual dispatcher that only reports.
