# Review: Onboarding Generator

## Cross-model plan review (Sonnet on the Opus plan) — APPROVE_WITH_CHANGES

2 MAJOR (single call needs `maxRetries: 0`; reuse `redactSecrets`) and 6 MINOR,
all applied to `plan.md` before implementation (see its last section).

## Architecture review (architecture-reviewer, Sonnet) — PASS

0 BLOCKER · 0 MAJOR · 3 MINOR (optional, not changed):

| # | Where | Finding | Decision |
|---|---|---|---|
| 1 | `server/src/modules/onboarding/routes.ts:17` | route builds `new OnboardingService(...)` instead of a container getter | kept: same pattern as skills/intent/polling/repos; one registration per process keeps coalescing correct |
| 2 | `server/src/modules/onboarding/helpers.ts:16-22` | type-only import of repo-intel fact DTOs | kept: types, not internals |
| 3 | `server/src/modules/onboarding/service.ts:5` | `resolveFeatureModel` from settings | existing precedent (intent) |

Invariants checked separately: onion layering (repo-intel only through the
facade, git/LLM only via adapters), workspace scoping through the `repos` join,
exactly one `completeStructured` per generate and none on GET, deterministic
reading path `pagerank × (1 + hotness)` in pure helpers, LLM paths/commands
verified and dropped, README/manifests `wrapUntrusted` + `redactSecrets` on
prompt and stored JSON, honest skeleton status + reason, identical vendored
contracts, no migration or dependency, client placement and i18n.

## Orchestrator fix

- `9f00335` — AC-26 race: two parallel POSTs could both miss the in-flight map
  (the lookup happened after `await requireRepo`). The promise is now
  registered before any await, keyed by workspace + repo; the `.it` test keeps
  the first call in flight with a 300 ms delayed mock.

## Tests (AC-derived)

| Module | Result |
|---|---|
| server onboarding suites (helpers, facts, service, ACs, `.it` with Docker) | 41/41 |
| client onboarding suites | 32/32 (full client suite 256/256) |

Gap: AC-32's 60 s bound is verified as configuration (`timeoutMs: 60000` +
outer deadline), not with a real timer.
