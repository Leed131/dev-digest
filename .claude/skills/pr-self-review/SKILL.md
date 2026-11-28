---
name: pr-self-review
description: Second-pass self-review of the UNCOMMITTED diff before you report a task as done. Routes each changed surface to its skills (client → client-ui-architecture + react-best-practices + react-testing-library; server → server-onion-architecture + fastify-best-practices + drizzle-orm-patterns) and reports findings. Manual only — run it with /pr-self-review.
disable-model-invocation: true
---

# pr-self-review — skill dispatcher

A Workflow skill: it does not hold rules itself, it **routes** the diff to the
skills that do. Invoke manually with `/pr-self-review` right before you say
"done" / open a PR. It never commits, pushes or edits files on its own — it
only reports; fixes are a separate, explicit step.

## Step 1 — Collect the uncommitted diff

```sh
git status --short
git diff HEAD --stat            # staged + unstaged vs last commit
git diff HEAD                   # full text, read it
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

Do not mark the task done while any CRITICAL finding or failing gate remains.
