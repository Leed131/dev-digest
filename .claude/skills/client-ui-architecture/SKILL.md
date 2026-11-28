---
name: client-ui-architecture
description: ALWAYS invoke before creating, moving or renaming any file under client/src (pages, components, hooks, styles, tests, i18n strings). Encodes where things go in the DevDigest Next.js App Router client — route folders, colocated _components, shared components, hooks, file naming and test placement. Do not add a client file without checking this skill.
metadata:
  version: "1.1.0"
---

# Client UI architecture — "what goes where"

Scope: `client/` only (`@devdigest/web`, Next.js 15 App Router, TanStack Query,
next-intl). It does NOT teach React or Next.js themselves — use
`react-best-practices`, `next-best-practices` and `react-testing-library` for
that. This skill answers one question: **which folder and file name does this
code belong in?**

Niche (no overlap):
- `next-best-practices` explains what each special file does (`page`,
  `layout`, `loading`, `error`, route groups, parallel routes) and covers RSC
  and performance.
- `react-best-practices` covers how to write components and hooks.
- This skill decides where project code goes, and only for this repo.
- Background and sources are in [README.md](README.md). Read it only when
  you change these rules.

## 1. Decision table

| You are adding… | Put it in | Example |
|---|---|---|
| A new screen / URL | `src/app/<route>/page.tsx` (thin entry, renders one view) | `src/app/skills/page.tsx` |
| A route with a dynamic segment | `src/app/<route>/[param]/page.tsx` | `src/app/agents/[id]/page.tsx` |
| A component used by ONE route | `src/app/<route>/_components/<Name>/` | `src/app/agents/_components/AgentCard/` |
| A sub-part used by ONE component | `<Name>/_components/<Child>/` (nest, do not hoist) | `AgentEditor/_components/SkillsTab/` |
| A component used by 2+ routes | `src/components/<kebab-name>/` | `src/components/findings-summary/` |
| A design-system primitive (Button, Badge, Modal…) | already in `src/vendor/ui` (`@devdigest/ui`) — reuse, do not fork | `import { Badge } from "@devdigest/ui"` |
| Server data (query / mutation) | `src/lib/hooks/<area>.ts` as `useXxx` | `useSkills()` in `src/lib/hooks/skills.ts` |
| A pure util shared by several areas | `src/lib/<kebab-name>.ts` | `src/lib/format-usd.ts` |
| API contract type | `src/vendor/shared/contracts/*.ts` (+ the server copy) | `Skill` in `knowledge.ts` |
| User-visible text | `messages/en/<namespace>.json` | `messages/en/skills.json` |

Rule of thumb: start colocated (`_components/`), hoist to `src/components/`
only when a SECOND route imports it.

## 2. App Router placement rules (why the table looks like this)

DevDigest uses the Next.js strategy "split project files by feature or route".
App-wide code lives outside `app/`, in `src/components` and `src/lib`. The
reasons:

1. **Safe colocation.** A folder under `app/` becomes a URL only when it has a
   `page.tsx` or `route.ts`, so anything else can sit next to the route that
   uses it.
2. **Private folders (`_name`)** are kept out of routing on purpose. Put
   route-private code in `_components/`, and do not invent other top-level
   names inside `app/`. Next to a component use plain `helpers.ts` and
   `constants.ts`, not `_lib/` or `_utils/`.
3. **Route groups `(name)`.** None exist yet. Add one only to share a
   `layout.tsx` between sibling routes without changing their URLs, for
   example `(lab)/agents` and `(lab)/skills`. Never add one just to sort
   folders.
4. **Keep the tree shallow.** Nest `_components` at most two levels
   (route → component → child). Deeper means the child should become its own
   component, or move up to the route's `_components`.
5. **Imports.** Use `@/…` (`@/lib/hooks/skills`, `@/components/app-shell`) for
   anything outside the current route folder, and relative `./` or `../` inside
   it, so moving a route folder does not break its internals.
6. **Do not mirror `src/` in a test tree.** Tests sit next to their code. The
   only exception is `src/test/`, which holds the app-wide smoke test and
   setup.

## 3. Naming

| Thing | Convention | Example |
|---|---|---|
| Component file + folder | PascalCase, the same name | `SkillCard/SkillCard.tsx` |
| Shared component folder | kebab-case, PascalCase component inside | `skill-type-badge/SkillTypeBadge.tsx` |
| Hook | `useXxx`, in an area file | `useSetAgentSkillLinks` in `hooks/skills.ts` |
| Util module | kebab-case verb or noun | `format-usd.ts`, `approx-tokens.ts` |
| Constants | `SCREAMING_SNAKE` exports in `constants.ts` | `SKILL_TYPE_COLORS` |
| Styles object | `export const s = {…}` in `styles.ts` | `s.card(active)` |
| Event props | `onXxx` on the component, `handleXxx` inside | `onToggle` |

Prefer a longer, specific name (`SkillImportPreviewList`) over another level
of nesting.

## 4. Component folder anatomy

```
<Name>/
  <Name>.tsx         the component (PascalCase, named export)
  index.ts           export { <Name> } from "./<Name>";
  styles.ts          export const s = { … } inline style objects (no CSS files)
  constants.ts       magic values, option lists, keys            (optional)
  helpers.ts         pure functions, no React                     (optional)
  <Name>.test.tsx    RTL test, next to the component              (optional)
  _components/       private children                             (optional)
```

- Folder and file names are PascalCase for components, kebab-case for
  `src/components/<name>/` folders and `src/lib/*.ts` modules.
- `page.tsx` stays thin: params/search parsing + one view component. Logic goes
  into the view's folder.
- Route-private folders start with `_` (`_components`) so Next.js never treats
  them as routes.

## 5. Data and state

- Fetch only through hooks in `src/lib/hooks/<area>.ts` (TanStack Query) using
  `api` from `src/lib/api.ts`. Components never call `fetch` directly.
- Query keys: `["skills"]`, `["skill", id]`, `["agent-skills", agentId]`.
  Mutations invalidate the list key and `setQueryData` the detail key.
- Tab / selection state that should survive reload lives in the URL
  (`?tab=skills`), as in `src/app/agents/[id]/_components/AgentEditorView/`.

## 6. Strings, money, contracts

- No hard-coded user-visible strings: `useTranslations("<namespace>")` with keys
  in `messages/en/<namespace>.json`.
- Money goes through `src/lib/format-usd.ts`.
- A new API field → add it to BOTH `client/src/vendor/shared` and
  `server/src/vendor/shared` (they are separate copies).

## 7. Tests

- `<Name>.test.tsx` next to the component; vitest + jsdom; mock hooks with
  `vi.mock("<relative path>/lib/hooks/<area>")` instead of a network.
- Wrap in `NextIntlClientProvider` with the real `messages/en/*.json`.
- Run by substring: `pnpm exec vitest run SkillsTab` (paths with `[id]` break
  vitest filters).

## 8. Review checklist (used by `pr-self-review`)

- [ ] Every new component sits in the narrowest folder that covers its users.
- [ ] Folder has `index.ts`; styles in `styles.ts`; no new `.css` files.
- [ ] `page.tsx` is thin.
- [ ] No `fetch` in components; new hooks live in `src/lib/hooks/`.
- [ ] No hard-coded UI strings; new keys exist in `messages/en/*.json`.
- [ ] Contract changes mirrored in both vendored `shared` copies.
- [ ] New behaviour has a colocated `*.test.tsx`.
- [ ] No new top-level folder in `app/` without a `page.tsx` (use `_components`);
      no route group without a shared layout.
- [ ] `_components` nesting is 2 levels deep at most; `@/` imports for code
      outside the route folder.
