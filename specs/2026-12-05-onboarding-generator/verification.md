# Verification Matrix: Onboarding Generator

Final SDD step — `plan-verifier` (Sonnet, read-only), 2026-12-05, commits
`6f55498..HEAD`. Tests: `H` onboarding-helpers, `A` onboarding-acs, `S`
onboarding-service, `IT` onboarding.it (Testcontainers pg), `F`
repo-intel-onboarding-facts (all `server/test/`); `V` OnboardingTourView, `TS`
TourSections, `SC` StatusChip, `HC` app-shell/helpers (client).

## Matrix AC → task → test → commit

| AC | Task | Test | Commit | Status |
|---|---|---|---|---|
| AC-1 | T7 | HC | 645ce40 | PASS |
| AC-2 | T7, T8 | V | 645ce40, 7777a13 | PASS |
| AC-3 | T8 | V, TS | 7777a13 | PASS |
| AC-4 | T7 | V, IT | 645ce40 | PASS |
| AC-5 | T5, T6 | IT, S | df1f8f0, 4b6954e | PASS |
| AC-6 | T5 | A "ONE narrative call", S, IT | df1f8f0, 53a8c82 | PASS |
| AC-7 | T2 | F, A | b5bd510 | PASS |
| AC-8 | T3 | H, A | 42ad625 | PASS |
| AC-9 | T3 | H, A, V | 42ad625 | PASS |
| AC-10 | T3 | H, A | 42ad625 | PASS |
| AC-11 | T8 | TS | 7777a13 | PASS |
| AC-12 | T3, T4, T8 | H, TS | 40abb4c, 7777a13 | PASS |
| AC-13 | T2, T3, T8 | H, F, TS | 42ad625, 7777a13 | PASS |
| AC-14 | T3, T8 | H, A, TS, V | 42ad625, 7777a13 | PASS |
| AC-15 | T3 | H, A | 42ad625 | PASS |
| AC-16 | T3, T8 | H, V | 42ad625, 7777a13 | PASS |
| AC-17 | T3 | H, A | 42ad625 | PASS |
| AC-18 | T3, T8 | H, A, TS | 42ad625, 7777a13 | PASS |
| AC-19 | T3, T5 | H, A, S, IT | df1f8f0 | PASS |
| AC-20 | T3, T5 | A, IT | 42ad625, df1f8f0 | PASS |
| AC-21 | T5 | A, S, IT | df1f8f0 | PASS |
| AC-22 | T1, T8 | SC | 255e7ef, 7777a13 | PASS |
| AC-23 | T1, T5 | A, IT | 255e7ef, df1f8f0 | PASS |
| AC-24 | T5, T8 | H, A, V | df1f8f0, 7777a13 | PASS |
| AC-25 | T5 | A, IT | df1f8f0 | PASS |
| AC-26 | T5 | S, IT | df1f8f0, 9f00335 | PASS |
| AC-27 | T6, T8 | IT, V | 4b6954e, 7777a13 | PASS |
| AC-28 | T8 | TS | 7777a13 | PASS |
| AC-29 | T3, T4, T5 | H, A, IT | 42ad625, 40abb4c | PASS |
| AC-30 | T5 | A, S, IT | df1f8f0 | PASS |
| AC-31 | T7 | V | 645ce40 | PASS |
| AC-32 (should) | T5 | IT (stored tour < 2 s) + manual demo 2026-12-06 | df1f8f0 | PASS — 60 s bound enforced by `timeoutMs: 60000` + timeout test; real run on sindresorhus/ky finished `status=ready`, reloads served the stored tour with no new LLM call (`docs/l05/ac32/`) |
| AC-33 | T7, T8 | TS, SC, V | 645ce40, 7777a13 | PASS |

## Lab requirements (evidence)

- **One narrative LLM call:** one `completeStructured` with `maxRetries: 0`
  (`server/src/modules/onboarding/service.ts`), zero calls on GET and on a
  degraded index; logged as `onboarding.generate … llm_calls=… cost_usd=…`.
- **Reading path by rank:** `pagerank × (1 + hotness)`, descending, path
  tie-break, top 10, exclusions (`server/src/modules/onboarding/helpers.ts`).
- **Honest skeleton:** `skeleton_index_degraded` / `skeleton_llm_failed` with
  `reason`; First tasks hidden; status shown as text in the chip.

## Open rows (block merge)

None. Closed by the manual demo (2026-12-06, Mac, real OpenRouter key) on an
unfamiliar open-source repo, `sindresorhus/ky` (98 indexed files):

```
onboarding.generate repo=sindresorhus/ky status=ready llm_calls=1 attempts=1 tokens_in=1827 tokens_out=3859 cost_usd=0.00026726
```

- Exactly one generate line and one LLM call (deepseek/deepseek-v4-flash,
  5,686 tokens, $0.0003); four later GETs of the tour made no LLM call.
- Tour shows "AI-enhanced", model, tokens, cost and the honest note that change
  history is unavailable (shallow clone), so the reading path uses import-graph
  rank only.
- Generation wall time is not in the log line; the 60 s bound rests on the
  configured timeout and its test.
- Screenshots: [tour](../../docs/l05/ac32/1-tour-ky.png),
  [full width](../../docs/l05/ac32/2-tour-ky-full.png).

## Verification commands

| Command | Result |
|---|---|
| `docker info` | OK |
| `cd server && pnpm typecheck` / `cd client && pnpm typecheck` | clean |
| `cd server && pnpm exec vitest run test/onboarding` | 36/36 (`.it` ran, not skipped) |
| client onboarding suites | 32/32 (reused: no client source change since 53a8c82) |

## Verdict

COMPLETE — 33 PASS / 0 PARTIAL / 0 MISSING; manual demo on sindresorhus/ky done 2026-12-06.
