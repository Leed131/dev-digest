# PR Self-Review — L06 Eval Pipeline

Run: 2026-12-10, skill `pr-self-review`, base `origin/lesson-6-lab/evals-start`,
branch `claude/project-thread-f6ukxm`. One reviewer sub-agent per bucket, each loaded
its skills with the Skill tool.

## 🔍 PR Self-Review Report

⚠️  Large PR detected: 67 files, ~9.3k lines changed (≈3.4k of it is the generated
drizzle snapshot JSON, spec and plan). Kept as one PR because it is one homework.

### Files analyzed
- UI Frontend: 24 files — frontend-architecture, react-best-practices, next-best-practices, typescript-expert, zod, security
- Backend/Domain: 16 files — onion-architecture, fastify-best-practices, drizzle-orm-patterns, postgresql-table-design, typescript-expert, zod, security
- Tests: 12 files — react-testing-library, typescript-expert

### Findings and what was done

| Severity | File:Line | Issue | Status |
|---|---|---|---|
| 🟡 HIGH | server/src/modules/evals/repository.ts:144 | Dashboard read every suite run with full snapshot jsonb | **Fixed**: summary column projection + 500-row cap |
| 🟡 HIGH | client/src/components/eval/CompareRunsModal/CompareRunsModal.tsx:66 | Failed Promote had no error toast | **Fixed**: try/catch → `notify.error` |
| 🟡 HIGH | server/src/modules/evals/__tests__/no-llm.test.ts:17 | Second test's LLM spy was never wired in (vacuous) | **Fixed**: now spies `globalThis.fetch` (all providers use it); import-allowlist test stays the main guard |
| 🔵 MEDIUM | server/src/modules/evals/repository.ts:132 | `listRuns` loaded snapshots for summaries | **Fixed** (same projection) |
| 🔵 MEDIUM | server/src/modules/evals/runner.ts:470 | Failed `insertResult` could count a case twice | **Fixed**: push to scored only after insert |
| 🔵 MEDIUM | server/src/modules/evals/service.ts:310 | Stale running runs reaped only by GET dashboard | **Fixed**: also reaped at the start of `startRun` |
| 🔵 MEDIUM | shared contracts `EvalCaseUpsert.source_finding_id` | Non-UUID reached a uuid column → 500 | **Fixed**: `z.string().uuid()` in both copies |
| 🔵 MEDIUM | server/src/modules/evals/repository.ts:164 | `listRecentRuns` dead code | **Fixed**: removed |
| 🔵 MEDIUM | client AgentEvalView.tsx:35 | Run selection survived switching agents | **Fixed**: `key={id}` on the view |
| 🔵 MEDIUM | client EvalsTab.tsx:71 | Case results could stay stale after a run finished | **Fixed**: one refetch when running → done |
| 🔵 MEDIUM | client EvalsTab.tsx:92, EvalCaseModal.tsx:104 | Delete / run-on-save errors were silent | **Fixed**: `onError` toasts |
| 🔵 MEDIUM | client EvalsTab.tsx:138 | Passing badge colour used another denominator | **Fixed** |
| 🔵 MEDIUM | client EvalDashboardView.tsx:19 | Null recall drawn as 0 in sparkline | **Fixed**: nulls filtered |
| 🔵 MEDIUM | client EvalsTab.tsx:64 | "never run" dot not announced | **Fixed**: `role="img"` |
| 🔵 MEDIUM | client modals.test.tsx | Vacuous assertion; `confirm` spy not restored | **Fixed** |
| 🔵 MEDIUM | server snapshot.test.ts | Shared mutable fixture; test scope unclear | **Fixed**: per-test factory + comment pointing to the it-test |
| 🔵 MEDIUM | server/src/modules/evals/service.ts:217, :156 | "one running run" and case-name uniqueness are check-then-insert, no DB constraint | **Deferred**: needs a second migration; single-user local app, UI disables the button while running. Noted for follow-up |
| 🔵 MEDIUM | server/src/db/schema/eval.ts:41 | No index leading with `source_finding_id` | **Deferred** with the above migration |
| 🔵 MEDIUM | server/src/modules/evals/service.ts:23 | Service imports `parseUnifiedDiff` adapter directly | **Kept**: same pattern as `reviews/diff-loader.ts`; the runner receives it injected, so tests stub it |
| 🔵 MEDIUM | server/src/modules/evals/service.ts:39 | `ConflictError` local to the module | **Kept**: only user; move to platform/errors when a second module needs 409 |
| 🔵 MEDIUM | client AgentEvalView.tsx:145 | MetricCard delta shown as ratio (0.04) | **Kept**: matches design 3 exactly ("82% ↑0.04") |
| 🔵 MEDIUM | others (redundant parse, test casts, spec-exists test) | minor | Kept |

### Contract sync check
`diff -r client/src/vendor/shared/contracts server/src/vendor/shared/contracts`:
- `eval-pipeline.ts` (new): identical except the `.js` import suffix, which is the
  client copy's convention; `test/eval-contracts-sync.test.ts` enforces this.
- `eval-ci.ts`, `knowledge.ts`: drift already present on the base branch, untouched
  by this PR → not counted against it.

### Test coverage gate
Every new component/module has tests: server `modules/evals/__tests__/*` +
`test/evals.it.test.ts`; client `components/eval/__tests__/*`, `TurnIntoEvalCase.test.tsx`.
Pages (`page.tsx`), `styles.ts` and the dashboard views are covered by the browser check.

### Ignored lines
- none

---

✅ PASS — no critical issues found

Verification after the fixes: `pnpm verify:l06` 29/29 + typecheck, client `pnpm test`
76/76, client and server typecheck clean.
