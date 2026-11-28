# client-ui-architecture (v1.1.0): research notes and sources

Read this only when you change the rules in SKILL.md. The skill applies these
sources to DevDigest. It does not repeat them.

## Next.js App Router (official)

- [Project structure and organization](https://nextjs.org/docs/app/getting-started/project-structure):
  - Safe colocation: a folder is routable only when it contains `page` or
    `route`.
  - Private `_folders` and route groups `(folder)`.
  - The `src/` folder and module path aliases (`@/*`).
  - Three strategies: (1) files outside `app/`, (2) top-level folders inside
    `app/`, (3) split by feature or route. **DevDigest uses (3), plus (1) for
    shared code.**
- [Colocation (v14 docs)](https://nextjs.org/docs/14/app/building-your-application/routing/colocation):
  the same rules, written before the page was merged into "Project structure".

## React file and folder structure

- [Kent C. Dodds, Colocation](https://kentcdodds.com/blog/colocation):
  "place code as close to where it's relevant as possible". This covers tests,
  styles and state. Don't mirror `src/` in a separate test tree.
- [Robin Wieruch, React Folder Structure](https://robinwieruch.de/react-folder-structure):
  the folder grows in steps: single file → component folder → feature folders
  → shared `components/`, `hooks/` and `utils/`.
- [Josh W. Comeau, Delightful React File/Directory Structure](https://joshwcomeau.com/react/file-structure/):
  each component is a folder with an `index` re-export plus `helpers` and
  `constants` files. Our anatomy follows this.
- [profy.dev, Screaming Architecture](https://dev.to/profydev/screaming-architecture-evolution-of-a-react-folder-structure-4g25):
  top-level folders should name features (routes), not technical layers.
- [Bulletproof React](https://github.com/alan2207/bulletproof-react):
  feature folders, no cross-feature imports, shared code at the top level.
- [React docs, Reusing logic with custom hooks](https://react.dev/learn/reusing-logic-with-custom-hooks):
  hooks are named `useXxx`. Extract a hook only when logic repeats.

## How each idea maps to DevDigest

| Idea | Where it shows up |
|---|---|
| Colocation | `app/<route>/_components/<Name>/` with its test, styles and helpers |
| Hoist when shared | `src/components/<kebab>/` only after a second route imports it |
| Features at the top level | top-level route folders: `agents`, `skills`, `repos`, `settings` |
| Server data in hooks | `src/lib/hooks/<area>.ts` (TanStack Query), never `fetch` in components |
| Shallow trees, longer names | at most 2 `_components` levels |

## Changelog

- **1.1.0** (2026-11-28): App Router placement rules, naming table, niche
  versus next-best-practices and react-best-practices, and this README with
  sources.
- **1.0.0** (2026-11-28): first version with the decision table, folder anatomy,
  data, strings, tests and checklist.
