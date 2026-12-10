---
name: unit-testing
description: DevDigest rules for hermetic unit tests (plain *.test.ts, vitest) in server/, reviewer-core/ and client/. ALWAYS invoke before writing or editing a *.test.ts unit test — fixed clock, cleanup after each test, mock only I/O boundaries, FakeLlmProvider for LLM calls, no snapshots of dynamic output, an expected-behaviour comment before every assertion. Not for *.it.test.ts integration tests.
---

# Unit testing (DevDigest)

Rules for ordinary hermetic unit tests: every `*.test.ts` / `*.test.tsx` that is **not** an
`*.it.test.ts` integration test. Unit tests run with no Docker, no network and no real clock.
Extracted from the `test-writer` agent's hard rules so any session can apply them.

## 1. Fixed clock

- Time-dependent code is tested with `vi.useFakeTimers()` and a fixed date set via
  `vi.setSystemTime(new Date("2026-01-15T12:00:00Z"))` (any literal, fixed date).
- Never call `Date.now()`, `new Date()` (without a literal argument) or `Math.random()` directly
  in a test body. Build dates from literals or relative to the fixed system time.
- Use seeded / deterministic ids from fixtures instead of random ids.

## 2. Cleanup after every test

- Every resource a test opens has a matching cleanup in `afterEach` (or `afterAll`):
  fake timers → `vi.useRealTimers()`, mocks/spies → `vi.restoreAllMocks()`, env stubs →
  `vi.unstubAllEnvs()`, globals → `vi.unstubAllGlobals()`.
- No state leaks between tests: each test must pass when run alone and in any order.

## 3. Mock only I/O boundaries

- Mock only what crosses the process boundary: network / HTTP clients, the clock, the filesystem,
  databases, and adapters that are not implemented yet.
- **Never mock the unit under test** — import the real function/class and call it.
- Prefer real objects for in-process collaborators (pure helpers, value objects, mappers).

## 4. LLM calls go through a fake provider

- Code that talks to an LLM is tested by injecting a `FakeLlmProvider` (or an equivalent test
  double) at the `LLMProvider` interface. No real model calls in unit tests.
- Assert on the **parsed structure** of the result (fields, types, counts, severities) — never on
  raw text or exact LLM-generated strings.

## 5. No snapshots of dynamic output

- Do not use `toMatchSnapshot()` / `toMatchInlineSnapshot()` for output that contains LLM text,
  timestamps or random ids.
- Use `toMatchObject()` with `expect.any(String)` / `expect.any(Number)` for the dynamic parts.

## 6. Expected-behaviour comment before every assertion

- Put a `//` comment stating the behavioural contract on the line **directly above every
  `expect(...)`** — one comment per `expect`, even when several `expect`s check related things,
  e.g. `// a review older than 24 hours is stale`. Do not let one comment cover a group of
  `expect`s; a reviewer (and the eval) checks each assertion line on its own.
- The comment describes the **expected behaviour**, not the code ("calls foo") — this is the
  guard against tautological tests that just restate current output.
- If the contract is unclear, write `// TODO: contract unclear — skipping assertion` instead of
  asserting whatever the code currently returns.

## Example

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { isExpired } from "./expiry";

describe("isExpired", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("treats a token issued 2 hours ago with a 1 hour TTL as expired", () => {
    const issuedAt = new Date("2026-01-15T10:00:00Z");
    // a token past its TTL must be reported as expired
    expect(isExpired(issuedAt, 60 * 60 * 1000)).toBe(true);
  });
});
```

## Out of scope

- `*.it.test.ts` integration tests (real Postgres via testcontainers, transaction rollback) — see
  the `test-writer` agent.
- React component specifics (queries, `userEvent`) — see the `react-testing-library` skill.
