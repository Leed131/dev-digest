# pr-self-review — L05 homework (PR Brief)

Date: 2026-12-05 · Scope: `git diff 461a0b9..HEAD` (the PR Brief feature; the merge of PR #50 was reviewed in its own PR) · 78 files.

Routing: client → client-ui-architecture, react-best-practices, react-testing-library · server → server-onion-architecture, fastify-best-practices, drizzle-orm-patterns · reviewer-core → server-onion-architecture (purity), typescript-expert · vendor/shared → zod (both copies) · migrations → none touched.

Findings: **0 CRITICAL · 1 WARNING · 2 SUGGESTION**

- [WARNING] `OverviewTab/_components/PrBriefBlock/_components/*` — one `_components` level deeper than client-ui-architecture §2.4 allows. Accepted: the plan (T9) names this path; the four children are private to `PrBriefBlock`.
- [SUGGESTION] `client/src/components/diff-viewer/CodeLine/CodeLine.tsx:73` — highlight style inline. Kept: `CodeLine` has no `styles.ts` and already styles rows inline (pre-existing pattern).
- [SUGGESTION] `server/src/modules/brief/service.ts` — in-flight coalescing is per process; documented in code and `server/INSIGHTS.md`.

Checked clean: thin routes, cross-module access only through container getters, Drizzle only in the repository, workspace scoping on every query (404 before any work), untrusted text fenced, no diff bodies to the model, grounded output, metadata-only logs, identical contract copies, no migration/lockfile/.env edits.

Gates: server typecheck ✓ · server vitest 499/500 (the one failure is the pre-existing flaky L05 `project-context-ac.it` AC-13, 7/7 when run alone) · client typecheck ✓ · client 328/328 ✓ · reviewer-core typecheck ✓ · 93/93 ✓

Verdict: **READY** (recorded with `self-review-gate.mjs record --verdict READY --critical 0`).

Gate fix found while recording: `self-review-gate.mjs` hashed the full binary patch against `origin/main`, which overflowed `maxBuffer` (ENOBUFS) on this branch because it carries the 85 MB L04 demo video. The fingerprint now hashes `git diff --raw --full-index` (blob ids): same "any change re-opens the gate" semantics, constant small output.

## Round 2 — Overview matched to the design (2026-12-06)

Routing: `client` (18 files) → client-ui-architecture, react-best-practices, react-testing-library.
No server, contract or migration changes; no new files under `client/src` (variants were added
as props: `IntentCard compact`, `BlastRadiusCard bare`, `VerdictBanner action/children/costSlot`).

| Severity | Finding | Status |
|---|---|---|
| — | No CRITICAL | — |
| MINOR | `PrDetailView` max width 1080 → 1280 affects every PR tab, not only Overview | Accepted: the design frame is ~1290 px wide; Files changed benefits too |
| MINOR | Risk severity is now screen-reader text only (icon colour + tooltip visually) | Accepted: AC-38 keeps a text signal for assistive tech; matches the design chip |
| MINOR | Long blast lists are capped (6 callers, 4 endpoints) behind "Show N more" | Covered by a new BlastRadiusCard test |

Checks: client `pnpm typecheck` clean; `vitest run src/app/repos` 215/215 green.

**Verdict: READY (0 CRITICAL).**
