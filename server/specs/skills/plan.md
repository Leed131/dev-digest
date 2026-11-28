# Plan — Skills (small steps, each verifiable)

1. **Contracts** (both vendored copies): `SkillSource += imported`;
   `Skill.agents_count`; `AgentSkillLink.enabled`; `SkillImportPreview`;
   `TraceSkill` + `RunTrace.config.skills`.
2. **DB**: `agent_skills.enabled` in `db/schema/agents.ts` → `pnpm db:generate`
   → new migration 0011 (old ones untouched).
3. **Server skills module** (`modules/skills/`): repository (workspace-scoped
   CRUD + versions + usage counts) → service (DTO mapping, version bump,
   import preview) → routes → register in `modules/index.ts`.
   Import helpers are pure (`import.ts`: zip reader on `node:zlib`, SKILL.md
   picker, frontmatter parser, sanitiser, warnings) → unit tests.
4. **Agents module**: links carry `enabled`; `POST /agents/:id/skills` accepts
   `links: [{skill_id, enabled}]` (ordered).
5. **Run executor**: load enabled links → format blocks → count tokens with
   `container.tokenizer` → log line → pass to `reviewPullRequest` → write
   `config.skills` into the trace.
6. **Seed**: Test Quality + API Contract agents and their skills (idempotent,
   by name; links only when the agent has none).
7. **Client**: hooks `lib/hooks/skills.ts`; `/skills` page (list + side panel
   Config/Preview + Add menu); `CreateSkillModal`, `ImportSkillModal`
   (upload → preview → confirm); Agent editor `SkillsTab`; trace drawer
   "Skills loaded" row + Skills block label with tokens.
8. **Tests**: server unit (import helpers, prompt blocks), client RTL
   (SkillsTab order/toggle, ImportSkillModal preview gate, trace skills row).
9. **Demo PRs** for the control experiment + importable sample skill files in
   `docs/skills-examples/`.
10. Gates: typecheck + unit tests in server, client, reviewer-core;
    `/pr-self-review`; `engineering-insights`.
