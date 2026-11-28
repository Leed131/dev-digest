# reviewer-core/ — `@devdigest/reviewer-core` (pure review engine)

Module guide. Root map: [../AGENTS.md](../AGENTS.md).

Diff → prompt → LLM → reduce → grounding gate → score. **No DB, GitHub or
filesystem access** — callers (the server, the CI runner) inject everything.

## Before answering

Search `reviewer-core/docs/`, `reviewer-core/specs/`, `reviewer-core/INSIGHTS.md`
and `../docs/agent-prompts/` first.

## Conventions (not obvious from code)

- **Pure engine:** no DB, GitHub, filesystem or env access; the caller (server,
  CI runner) injects the LLM provider and resolved strings (skills, memory,
  specs). Skills arrive as ready-made `### Skill: <name>` blocks.
- Everything repo- or author-derived goes through `wrapUntrusted()` in
  `src/prompt.ts`; the injection guard is appended to EVERY system prompt.
- Findings that do not point at changed lines are dropped by the grounding gate
  (`src/grounding.ts`); the score is computed from grounded findings, not taken
  from the model.
- Package manager is **npm**; the server compiles this package from source, so a
  change here must also pass `pnpm typecheck` in `server/`.

## Use when

- Pipeline stages, public API → read [README.md](README.md)
- Prompt blocks, output conventions, severity/gate → read [../docs/agent-prompts/README.md](../docs/agent-prompts/README.md)
- Deep-dives → read [docs/](docs/) · specs → read [specs/](specs/) ·
  findings → read [INSIGHTS.md](INSIGHTS.md)

## Layout

```
src/review/run.ts      reviewPullRequest(): select mode → prompt → LLM → reduce → ground; sums tokens + costUsd
src/prompt.ts          prompt assembly (system, repo_map, callers, diff, …)
src/grounding.ts       grounding gate: keeps findings that point at changed lines
src/review/reduce.ts   merge chunk reviews
src/llm/openrouter.ts  OpenRouter client (real cost in usage.cost)
```

## Commands (run inside `reviewer-core/`, package manager is **npm**)

```sh
npm run typecheck
npm test
```

## Code conventions

- Keep it pure: no imports from `server/` or `client/`, no I/O. New inputs are
  passed in as arguments.
- The server compiles this package from source (`../reviewer-core/src` alias), so
  after a change also run `pnpm typecheck` in `server/`.
- Do not edit `package-lock.json` by hand; no new dependencies without asking.
