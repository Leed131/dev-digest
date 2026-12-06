# Skills

Reusable AI skills that provide specialized knowledge and workflows. Canonical location is `.claude/skills/` with a symlink at `.cursor/skills/ → ../.claude/skills` for Cursor compatibility. Shared with the team via version control.

## Catalog

| Skill | Scope | Description |
|-------|-------|-------------|
| [fastify-best-practices](fastify-best-practices/SKILL.md) | Backend | Fastify routes, plugins, JSON-schema validation, error handling |
| [drizzle-orm-patterns](drizzle-orm-patterns/SKILL.md) | Backend | Drizzle schema, queries, relations, transactions, migrations |
| [postgresql-table-design](postgresql-table-design/SKILL.md) | Backend | Postgres schema design, data types, indexing, constraints |
| [next-best-practices](next-best-practices/SKILL.md) | Frontend | Next.js App Router, RSC boundaries, data fetching, optimization |
| [react-best-practices](react-best-practices/SKILL.md) | Frontend | React anti-patterns, state management, hooks rules |
| [react-testing-library](react-testing-library/SKILL.md) | Frontend | General-purpose React Testing Library guide with Vitest |
| [zod](zod/SKILL.md) | Full-stack | Zod schema validation, parsing, error handling, type inference |
| [typescript-expert](typescript-expert/SKILL.md) | Full-stack | Type-level programming, performance, tooling, migrations |
| [security](security/SKILL.md) | Full-stack | OWASP Top 10:2025, auth, injection, uploads, secrets |
| [mermaid-diagram](mermaid-diagram/SKILL.md) | Shared | Mermaid diagrams in markdown (flowcharts, sequence, ERD, …) |
| [client-ui-architecture](client-ui-architecture/SKILL.md) | Frontend | v1.1.0 · Where client files go: App Router placement (safe colocation, `_private`, route groups), naming, shared components, hooks, tests; sources in its README |
| [server-onion-architecture](server-onion-architecture/SKILL.md) | Backend | v1.1.0 · Onion layers for Fastify + Drizzle + Zod: route → service → repository via the container; adapters only at the edge; sources in its README |
| [pr-self-review](pr-self-review/SKILL.md) | Shared | v2.0.0 · `/pr-self-review` over the branch diff, routed to each surface's skills; a hook blocks PR create/push/merge while a CRITICAL remains |
| [run-plan](run-plan/SKILL.md) | Shared | v1.0.0 · `/run-plan <plan.md>` executes an approved SDD plan: implementer per task (1 commit, AC-IDs in message) → test-writer ∥ architecture-reviewer → plan-verifier matrix |
| [workflow-retro](workflow-retro/SKILL.md) | Shared | v1.0.0 · `/workflow-retro [deep]` after a pipeline run: tokens, cache read, tool calls, duration, concurrency per agent (nested in deep mode) → concrete actions + `docs/retros/ledger.md` |
| [engineering-insights](engineering-insights/SKILL.md) | Shared | After a coding task, append non-obvious findings to the module's INSIGHTS.md (file:line + date) |

## What Are Skills?

Skills are modular packages that extend the AI agent with specialized knowledge and workflows. Unlike rules (always applied) or agents (invoked for specific tasks), skills are loaded on-demand when the agent determines they're relevant.

### Skills vs Rules vs Commands vs Agents

| Type | Scope | Loaded | Purpose |
|------|-------|--------|---------|
| **Rules** (`.mdc`) | Project conventions | Always or by file pattern | Persistent guardrails |
| **Commands** (`.md`) | User actions | On `/command` invocation | Slash commands |
| **Skills** (`.md`) | Domain knowledge | On-demand by agent | Specialized knowledge |
| **Agents** (`.md`) | Workflows | Via Task tool | Subagent orchestration |

## Creating New Skills

Each skill has:

- `SKILL.md` — Main skill file with rules and conventions (required)
- `examples.md` — Code examples showing good/bad patterns (recommended)
- `references.md` — Sources and rationale (optional)
