# client — engineering insights

Append-only log of non-obvious findings, written by agents via the
`engineering-insights` skill. Newest entries at the bottom of each section.
Review and prune periodically; stale entries are harmful.

## Non-obvious dependencies

- **2026-11-28** · `@devdigest/shared` resolves to the client's OWN vendored copy, not the server's; a new API field (e.g. `last_run_cost_usd`) must be added to `client/src/vendor/shared/contracts/*` too, or `PrMeta` silently lacks it and the UI never renders it — evidence: `client/tsconfig.json:24`, `client/src/vendor/shared/contracts/platform.ts:177`
  The two copies already differ in comments; diff them (`diff -r server/src/vendor/shared client/src/vendor/shared`) before editing.
- **2026-11-28** · Adding a PR list column needs THREE coordinated edits: a new width in `GRID` (shared by header and rows), a key in `COLUMN_KEYS` at the same index as the new cell in `PRRow`, and `list.columns.<key>` in `prReview.json`; a mismatch shifts every column silently (no test catches it) — evidence: `client/src/app/repos/[repoId]/pulls/constants.ts:27`, `client/src/app/repos/[repoId]/pulls/constants.ts:42`
- **2026-11-28** · Timeline rows (`RunHistory`) only get `RunSummary` (findings_count, blockers — no per-severity split); per-severity icons are derived in `FindingsTab` from the already-loaded `ReviewRecord[]` keyed by `run_id`, so no API change was needed — evidence: `client/src/app/repos/[repoId]/pulls/[number]/_components/FindingsTab/FindingsTab.tsx:44`

## Fixes & gotchas

- **2026-11-28** · `pnpm exec vitest run "src/app/repos/[repoId]/..."` finds no tests: vitest treats the path filter as a pattern and the `[repoId]` brackets break it; filter by a plain substring instead (`pnpm exec vitest run PRRow`) — evidence: `client/src/app/repos/[repoId]/pulls/_components/PRRow/PRRow.test.tsx:1`
- **2026-11-28** · `Badge` from `@devdigest/ui` has no `title`/`aria-*`/`data-*` props, so tooltips and test ids must go on a wrapping `<span>` — evidence: `client/src/vendor/ui/primitives/Badge.tsx:5`, `client/src/app/repos/[repoId]/pulls/_components/PRRow/PRRow.tsx:36`
- **2026-11-28** · Components that call `useRouter()` (e.g. `PRRow`) crash in jsdom unless the test mocks `next/navigation`; copy the `vi.mock("next/navigation", …)` pattern — evidence: `client/src/app/repos/[repoId]/pulls/_components/PRRow/PRRow.test.tsx:13`
- **2026-11-28** · Trace drawer `Stat` renders label and value as sibling divs with no test id; assert a stat with `getByText("COST").nextElementSibling` (labels come upper-case from `runs.json`) — evidence: `client/src/app/repos/[repoId]/pulls/[number]/_components/RunTraceDrawer/RunTraceDrawer.test.tsx:54`
- **2026-11-28** · `DevDigest Design (standalone).html` is a JS bundle (grep finds no UI text); render it headless with Playwright, dump `document.body.innerText` and screenshot the element around a known string (e.g. `9,119 tok · $0.0013`) to read exact column order and formats — evidence: `client/specs/run-cost.md:57`
  The design shows cost in 5 places with 4 formats; they map to the `RunCostBadge` variants.
- **2026-11-28** · Hiding zero-count severity counters (as the design does) must keep the ACTIVE level visible even at 0, otherwise turning on Hide low confidence can remove the pill that clears the filter and strand the list in the empty state — evidence: `client/src/app/repos/[repoId]/pulls/[number]/_components/SeverityCounters/SeverityCounters.tsx:26`
- **2026-11-28** · Visual check of the PR page without Postgres/API (Docker Hub returned 429 for `pgvector/pgvector:pg16` in the cloud sandbox): run `pnpm dev` and in Playwright `page.route("http://localhost:3001/**")` serving JSON for `/repos`, `/repos/:id/pulls`, `/pulls/:id`, `/pulls/:id/reviews` (others can return `[]`); the route is keyed by PR number but resolved to the uuid via the pulls list — evidence: `client/src/app/repos/[repoId]/pulls/[number]/page.tsx:35`
- **2026-11-28** · `Dropdown` from `@devdigest/ui` closed the menu on every row click; multi-select rows need the additive `keepOpen`/`checked` fields on `DropdownItemDef` (checked rows get `role="menuitemcheckbox"`, query them with `getByRole("menuitemcheckbox", { name })`) — evidence: `client/src/vendor/ui/kit/Dropdown.tsx:8`
- **2026-11-28** · To screenshot the Timeline with a mocked API, also mock `GET /pulls/:id/runs` (`usePrRuns`); without it the Timeline section is not rendered at all — evidence: `client/src/lib/hooks/reviews.ts:43`
- **2026-11-28** · The PR list card (`tableCard`) has `overflow: hidden`, so an absolutely positioned popover in a row gets clipped; `FindingsSummary` uses `position: fixed` from the trigger rect (flips up when there is no room, closes on scroll) — evidence: `client/src/app/repos/[repoId]/pulls/styles.ts:92`
- **2026-11-28** · Any component inside `PRRow` that calls a TanStack Query hook breaks the PRRow tests ("No QueryClient set"); mock `@/lib/hooks/reviews` in `PRRow.test.tsx` instead of wrapping in a provider — evidence: `client/src/app/repos/[repoId]/pulls/_components/PRRow/PRRow.test.tsx:17`
- **2026-11-28** · jsdom's `File` has no `arrayBuffer()`; read uploads with `FileReader.readAsArrayBuffer` (helper `readBytes`) or RTL upload tests crash with 'file.arrayBuffer is not a function' — evidence: `client/src/app/skills/_components/ImportSkillModal/helpers.ts:22`
- **2026-11-28** · The trace drawer's Prompt assembly section is collapsed by default, so prompt-block labels (e.g. 'Skills — 2 skills · 1,510 tokens') are not in the DOM until a test clicks 'Prompt assembly' — evidence: `client/src/app/repos/[repoId]/pulls/[number]/_components/RunTraceDrawer/_components/TraceBody/TraceBody.tsx:90`
- **2026-11-28** · Agent editor `ConfigTab` resets its draft only through `key={agent.id}` in `AgentEditor` (no effect); do not key on `agent.version` — a save bumps the version and the remount would wipe `useUpdateAgent` state, hiding the inline 'Saved (vN)' note. `ConfigTab.test.tsx` renders via `AgentEditor` so it fails if the key is dropped — evidence: `client/src/app/agents/[id]/_components/AgentEditor/AgentEditor.tsx:30`

## Measured facts

- **2026-11-28** · Full client suite: 13 files / 38 tests in ~6.5 s (`cd client && pnpm test`), typecheck ~10 s; no Docker or API needed — evidence: `client/vitest.config.ts:1`
- **2026-11-28** · Client suite after the 3-screen cost feature: 15 files / 53 tests in ~7.3 s (`cd client && pnpm test`) — evidence: `client/vitest.config.ts:1`
- **2026-11-28** · Client suite after the severity counters feature: 16 files / 69 tests in ~5.8 s (`cd client && pnpm test`); typecheck clean — evidence: `client/vitest.config.ts:1`
- **2026-11-28** · Client suite after the pick-agents menu: 17 files / 78 tests in ~6.2 s (`cd client && pnpm test`); typecheck clean — evidence: `client/vitest.config.ts:1`
- **2026-11-28** · Client suite after the ConfigTab draft refactor and dead-code removal: 23 files / 115 tests in ~10.5 s (`cd client && pnpm exec vitest run`); typecheck clean — evidence: `client/vitest.config.ts:1`

## Surprises

- **2026-11-28** · Review runs on flash-class models cost fractions of a cent, so `toFixed(2)` would render every badge as `$0.00`; `formatUsd` keeps 4 decimals below one cent — evidence: `client/src/lib/format-usd.ts:5`
- **2026-11-28** · `FindingCard` styles mix the `borderColor` shorthand with `borderLeftColor`, so any change of `focused` (j/k, or a filter that resets focus to 0) logs a React "Updating a style property during rerender" warning in tests; it is pre-existing and harmless, not caused by the caller — evidence: `client/src/app/repos/[repoId]/pulls/[number]/_components/FindingCard/styles.ts:10`
- **2026-11-28** · `ReviewRecord` carries `cost_usd` but no duration, so a client-only per-agent estimate can show cost but not time; a time estimate needs a server field — evidence: `client/src/vendor/shared/contracts/review-api.ts:36`
- **2026-11-28** · The vendored `Toggle` (`role="switch"`) takes no label prop, and an `aria-label` on a wrapping `<div>` does not name it; wrap it in a `<label>` with visually hidden text so `getByRole("switch", { name })` works without forking the primitive — evidence: `client/src/app/skills/_components/SkillCard/SkillCard.tsx:50`
- **2026-11-28** · Optimistic local state over a mutation (Agent editor Skills tab) needs an `onError` that rebuilds from the query data; the global `MutationCache` toast reports the error but does not revert the UI — evidence: `client/src/app/agents/[id]/_components/AgentEditor/_components/SkillsTab/SkillsTab.tsx:30`
