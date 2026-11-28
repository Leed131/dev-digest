---
name: pr-self-review
description: Self-review of the branch's local changes before a PR is opened, pushed or merged. Routes each changed surface to its skills (client → client-ui-architecture + react-best-practices + react-testing-library; server → server-onion-architecture + fastify-best-practices + drizzle-orm-patterns), reports findings and records a verdict; a hook blocks PR create/push/merge while any CRITICAL remains. Run it with /pr-self-review.
disable-model-invocation: true
metadata:
  version: "2.0.0"
---

# pr-self-review — skill dispatcher

A Workflow skill: it does not hold rules itself, it **routes** the diff to the
skills that do. It never commits, pushes or edits files. It only reports and
records a verdict, and fixes are a separate, explicit step.

**When it runs:**
- **Manually:** `/pr-self-review`, at any time.
- **Before every PR:** the `PreToolUse` hook in `.claude/settings.json` runs
  `.claude/hooks/self-review-gate.mjs`. It refuses `gh pr create`,
  `gh pr merge`, `git push` and the GitHub MCP create/merge tools until this
  skill has recorded `READY` with 0 CRITICAL for exactly the current diff. Any
  later edit changes the diff fingerprint, so the review has to run again.

It stays `disable-model-invocation` on purpose. The model cannot "decide" to
skip it, and the hook is what makes it mandatory. Design notes are in
[README.md](README.md).

## Step 1 — Collect the branch diff (everything a PR would contain)

```sh
BASE=$(git merge-base HEAD origin/main)    # fall back to HEAD if there is no origin/main
git status --short
git diff $BASE --stat                      # committed + staged + unstaged vs base
git diff $BASE                             # full text, read it
git ls-files --others --exclude-standard   # new untracked files: read them too
```

If the diff is empty, say so and stop.

## Step 2 — Classify changed surfaces

| Path prefix | Surface | Skills to load (in this order) |
|---|---|---|
| `client/` | client | `client-ui-architecture` → `react-best-practices` → `react-testing-library` (+ `next-best-practices` if `src/app/**/page.tsx`/`layout.tsx` changed) |
| `server/` | backend | `server-onion-architecture` → `fastify-best-practices` → `drizzle-orm-patterns` (+ `postgresql-table-design` if `db/schema/` changed) |
| `reviewer-core/` | engine | `server-onion-architecture` (purity rules) → `typescript-expert` |
| `*/vendor/shared/` | contracts | `zod`; check BOTH copies changed together |
| `server/src/db/migrations/` | migrations | refuse edits to existing files; only new generated ones |
| `.claude/skills/`, `AGENTS.md`, `CLAUDE.md` | harness | check English-only + frontmatter is valid YAML |

Print the routing table you actually used, e.g.:

```
client  (7 files) → client-ui-architecture, react-best-practices, react-testing-library
server  (5 files) → server-onion-architecture, fastify-best-practices, drizzle-orm-patterns
```

## Step 3 — Review each surface against its skills

Read each routed SKILL.md (its checklist section first) and walk the diff of
that surface against it. For every problem record:

```
[SEVERITY] path:line — rule broken (skill name) — suggested fix
```

SEVERITY = `CRITICAL` (bug, security, data loss, layer violation that leaks an
adapter into a route), `WARNING` (convention broken, missing test),
`SUGGESTION` (style). Skip anything not backed by a skill rule or a real bug.

## Step 4 — Definition-of-done checks

For each touched module run only its fast gates (see the module `AGENTS.md`):
`pnpm typecheck` + unit tests (server/client), `npm run typecheck && npm test`
(reviewer-core). Report pass/fail with counts; on failure show only the errors.

## Step 5 — Report

```
pr-self-review — <n> files, surfaces: client, server
Skills applied: …
Findings: <n> CRITICAL · <n> WARNING · <n> SUGGESTION
  …list…
Gates: server typecheck ✓ · server unit 190/190 ✓ · client typecheck ✓ · client 85/85 ✓
Verdict: READY | FIX FIRST
```

## Step 6 — Record the verdict (this unlocks or keeps the gate closed)

```sh
node .claude/hooks/self-review-gate.mjs record --verdict READY --critical 0
# or, with blockers:
node .claude/hooks/self-review-gate.mjs record --verdict FIX_FIRST --critical <n>
```

`READY` requires 0 CRITICAL and all gates green. Otherwise record `FIX_FIRST`.
Never record `READY` to get past the hook. Do not mark the task done while any
CRITICAL finding or failing gate remains.
