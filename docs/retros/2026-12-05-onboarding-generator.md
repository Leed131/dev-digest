# Retro: Onboarding Generator — 2026-12-05 (quick, harness-reported)

Second SDD pipeline run, after the agent changes from the first retro and the
alignment with the instructor's prompts. Same measurement limits: cloud
session, no transcripts on disk → harness usage per subagent call, cache read
n/a, parent session not included.

Order: spec-creator (blocking questions) → user: "defaults" → spec-creator
(spec) → implementation-planner → cross-model plan review → implementer T1 →
(implementer server T2–T6 ∥ implementer client T7–T8) → orchestrator fix
(AC-26 race, Docker restart) → (architecture-reviewer ∥ test-writer) →
orchestrator T9 docs → plan-verifier.

| # | Agent | Model | Tokens | Tool calls | Duration |
|---|---|---|---|---|---|
| 1 | spec-creator — blocking questions | sonnet | 65.0k | 6 | 30 s |
| 2 | spec-creator — spec (33 AC) | sonnet | 98.8k | 15 | 85 s |
| 3 | implementation-planner | opus | 89.7k | 26 | 182 s |
| 4 | cross-model plan review | sonnet | 63.1k | 7 | 46 s |
| 5 | implementer T1 (contracts) | sonnet | 31.4k | 5 | 60 s |
| 6 | implementer server T2–T6 (∥ 7) | sonnet | 133.1k | 32 | 457 s |
| 7 | implementer client T7–T8 (∥ 6) | sonnet | 93.5k | 24 | 320 s |
| 8 | architecture-reviewer (∥ 9) | sonnet | 55.1k | 5 | 35 s |
| 9 | test-writer (∥ 8) | sonnet | 73.9k | 10 | 97 s |
| 10 | plan-verifier | sonnet | 58.7k | 6 | 58 s |

**Totals:** 762k subagent tokens · cache read n/a · 136 tool calls · ≈ 23 min
agent time, ≈ 17 min wall (two parallel stages) · peak concurrency 2 · 10
calls · Opus share 12%.

## Trend vs the first run (Project Context Folder)

| Metric | Run 1 | Run 2 | Δ |
|---|---|---|---|
| Subagent tokens | 855k | 762k | −11% (with more AC: 33 vs 27, plus a cross-model review) |
| implementation-planner | 175.6k / 46 tools | 89.7k / 26 tools | −49% — "verify, don't rediscover" + facts in the brief worked |
| Implementers (total) | 304k | 258k | −15% — shared digest in the brief, related tests only |
| plan-verifier | 63.9k / 151 s | 58.7k / 58 s | −62% time — reused test-writer results |
| Wall time | ≈ 30 min | ≈ 17 min | parallel server ∥ client implementers |

## Per agent: difficulties · easy · duplicated · missed

- **spec-creator** — easy: blocking-first dialog gave 5 clear questions; the
  user answered with one word. Difficulty: no Grep/Glob in the emulated run,
  so it read known paths only. Spec came out at ~3k words (limit ~1.2k).
- **implementation-planner** — easy: found the existing `onboarding` table,
  prompt template and feature model, so no migration was needed. Missed: the
  adapter's built-in retries — caught by the cross-model review.
- **cross-model review** — the cheapest high-value step (63k): 2 MAJOR
  (hidden retries would break "one LLM call"; an existing `redactSecrets`).
- **implementer server** — difficulty: the Docker daemon had died, so the
  `.it` suite skipped silently and the agent reported it honestly. Missed:
  the coalescing race (AC-26), found by the orchestrator's `.it` run.
- **implementer client** — easy: design screenshots + digest were enough; no
  rework.
- **architecture-reviewer** — PASS with 3 optional MINOR in 35 s.
- **test-writer** — no AC was missing a test, it added service-level checks
  for the two lab requirements (one call, rank order).
- **plan-verifier** — reused results; flagged AC-32 timing as PARTIAL.

## Actions for the next run

1. `/run-plan`: before any test step, check `docker info` and start the
   daemon if needed; a skipped `.it` suite blocks the task
   (`.claude/skills/run-plan/SKILL.md`, budget guard).
2. Keep the cross-model plan review as a fixed step between planner and
   implementer (`.claude/agents/README.md` pipeline).
3. `spec-creator`: enforce the ~1.2k-word limit by moving traceability details
   into the AC table instead of a second table.
4. Implementer briefs for parallel work must include "stage only your paths"
   (worked: no index conflicts in two parallel implementers).
