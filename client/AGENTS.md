# client/ — `@devdigest/web` (Next.js 15 App Router)

Module guide. Root map: [../AGENTS.md](../AGENTS.md).

## Before answering

Search `client/docs/`, `client/specs/`, `client/INSIGHTS.md` first.

## Conventions (not obvious from code)

- Types/contracts come from `@devdigest/shared` (Zod) — never hand-duplicate
  them. NOTE: it resolves to the client's own copy `src/vendor/shared/`; a new
  API field goes into BOTH copies (client and server).
- All API access goes through `src/lib/api.ts` (`api.get/post/put/del`), wrapped
  in TanStack Query hooks in `src/lib/hooks/<area>.ts` — no `fetch` in components.
- UI primitives come from `@devdigest/ui` (`src/vendor/ui`); do not fork them.
- Where a new file goes (routes, `_components`, shared components, tests) is the
  `client-ui-architecture` skill.

## Use when

- Page/route map, commands → read [README.md](README.md)
- UI primitives (`Badge`, `Icon`, `CircularScore`, …) → [src/vendor/ui/README.md](src/vendor/ui/README.md)
- Deep-dives → read [docs/](docs/) · UI/flow specs → read [specs/](specs/) ·
  findings → read [INSIGHTS.md](INSIGHTS.md)

## Layout

```
src/app/                         Next.js routes; feature components in `_components/<Name>/`
  repos/[repoId]/pulls/          PR list (PRRow, FilterBar; GRID + COLUMN_KEYS in constants.ts)
  repos/[repoId]/pulls/[number]/ PR detail: FindingsTab, ReviewRunAccordion, RunHistory, RunTraceDrawer, …
  repos/[repoId]/conventions/    Conventions extractor: ConventionCard, CreateSkillFromConventionsModal
src/components/                  app-wide components (app-shell, run-cost-badge, …)
src/lib/api.ts                   apiFetch → http://localhost:3001
src/lib/hooks/*.ts               TanStack Query hooks (core.ts = repos/pulls, reviews.ts, trace.ts)
src/lib/types.ts                 re-exports contract types from @devdigest/shared
src/vendor/shared, vendor/ui     contracts (client copy), UI primitives (@devdigest/ui)
messages/en/*.json               next-intl strings (prReview.json, runs.json, …)
```

## Commands (run inside `client/`)

```sh
pnpm dev          # web on :3000 (needs the API on :3001)
pnpm typecheck
pnpm test         # vitest + jsdom, fetch mocked; no API or Docker needed
pnpm exec vitest run PRRow   # filter by plain substring — `[repoId]` paths break filters
```

## Code conventions

- Components: `PascalCase/PascalCase.tsx` + `index.ts` re-export; tests next to
  them as `PascalCase.test.tsx`. Route-private components go in `_components/`.
- Styles are inline style objects in `styles.ts` (`s.row(h)`), not CSS files.
- User-visible strings go to `messages/en/*.json` (`useTranslations("prReview")`).
- Hooks: `useXxx` in `src/lib/hooks/<area>.ts`.
- `@devdigest/shared` resolves to the client's OWN copy in `src/vendor/shared/`;
  a new API field must be added here as well as in the server copy.
- Money: format with `src/lib/format-usd.ts`; unknown cost renders a dash or nothing, never `$0.00`.
- Design reference: `DevDigest Design (standalone).html` (course materials); match column order and stat order to it.
