# e2e/ — `@devdigest/e2e` (deterministic browser flows)

Module guide. Root map: [../AGENTS.md](../AGENTS.md).

Flows drive the real web app through the agent-browser CLI (CDP, no LLM) against
a seeded stack, so nothing triggers a model call.

## Before answering

Search `e2e/docs/`, `e2e/specs/`, `e2e/INSIGHTS.md` first.

## Conventions (not obvious from code)

- Flows never call a live model or GitHub: they rely on the seeded data
  (`server/src/db/seed.ts`), so a seed change can break a flow.
- `e2e:hermetic` runs its own stack on :5433/:3101/:3100 and is safe next to
  the dev stack; `npm test` uses YOUR running stack.

## Use when

- How a flow works, hermetic vs own stack, coverage → read [README.md](README.md)
- Test strategy across modules → read [../TESTING.md](../TESTING.md)
- Deep-dives and plans → read [docs/](docs/) · flows → [specs/](specs/) ·
  findings → read [INSIGHTS.md](INSIGHTS.md)

## Layout

```
specs/*.flow.json   the flows themselves (this module's "specs/" = test specs, not feature specs)
lib/assert.ts       assertions used by flows
run.ts              runner
```

## Commands (run inside `e2e/`, package manager is **npm**)

```sh
npm run typecheck
npm run e2e:hermetic   # isolated stack on :5433/:3101/:3100, safe next to your dev stack
npm test               # against your own running stack
```

## Code conventions

- Flows must be deterministic: rely on seeded data (`server/src/db/seed.ts`),
  never on a live model or GitHub.
- A UI text or route change in `client/` can break a flow — grep `specs/` for
  the string before renaming it.
