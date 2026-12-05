# Retro: Project Context Folder — 2026-12-05 (quick, harness-reported)

First full SDD pipeline run (cloud session). Deep mode was not possible: the
cloud container does not persist session transcripts
(`~/.claude/projects/<project>/*.jsonl` absent), so numbers come from the
usage line the harness returns for each subagent call (tokens, tool uses,
duration). Cache read is not reported there → n/a. The parent (orchestrator)
session is not included.

| # | Agent (emulated?) | Model | Tokens | Tool calls | Duration |
|---|---|---|---|---|---|
| 1 | spec-creator — draft (general-purpose + agent file) | sonnet | 72.4k | 6 | 49 s |
| 2 | spec-creator — close 5 clarifications | sonnet | 58.4k | 12 | 38 s |
| 3 | implementation-planner | opus | 175.6k | 46 | 264 s |
| 4 | implementer T1–T4 | sonnet | 76.7k | 27 | 305 s |
| 5 | implementer T5–T7 | sonnet | 108.2k | 31 | 349 s |
| 6 | implementer T8–T11 | sonnet | 119.1k | 37 | 394 s |
| 7 | test-writer (∥ 8) | sonnet | 97.1k | 19 | 224 s |
| 8 | architecture-reviewer (∥ 7) | sonnet | 83.5k | 9 | 41 s |
| 9 | plan-verifier | sonnet | 63.9k | 8 | 151 s |

**Totals:** 855k subagent tokens · cache read n/a · 195 tool calls · ≈ 30 min
agent time (≈ 29.5 min wall, stages 7–8 overlapped) · peak concurrency 2 ·
9 subagent calls · Opus share 21% of tokens.

Order: spec-creator (draft) → user answers → spec-creator (clarify) →
implementation-planner → implementer T1–T4 → implementer T5–T7 → implementer
T8–T11 → (test-writer ∥ architecture-reviewer) → fix of 2 MINOR by the
orchestrator → plan-verifier.

## Per agent: difficulties · easy · duplicated · missed

- **spec-creator** — easy: grounded the spec in `run-executor.ts` and found the
  existing `specs_read: []`; difficulty: no MCP API in the cloud, so system
  state came from the repo only; the clarify round needed no new reasoning.
- **implementation-planner** — difficulty: no Grep/Bash, so three facts stayed
  "unverified" and were handed to implementer; easy: AC coverage table on the
  first pass.
- **implementer** — easy: every task green on the first full run; duplicated:
  AGENTS.md/INSIGHTS/spec/plan re-read in all three calls; missed: AC-20 and a
  server-side AC-13 test (left for test-writer).
- **test-writer** — difficulty: second review of the same PR is deduplicated
  by the executor, so the AC-13 test needed two repos; caught all gaps the
  implementers listed.
- **architecture-reviewer** — found 2 MINOR (deep type import, duplicate
  service instance) that the implementer's self-check missed.
- **plan-verifier** — duplicated: full server suite re-run after test-writer.

## Findings

1. **implementation-planner is the most expensive call** (175.6k, 21%, 46
   tool calls) — it explored ~40 files itself, although the spec's "Context"
   section already cited the key `path:line` facts.
2. **Duplicated context across implementers** — each of the 3 implementer
   calls re-read root/module `AGENTS.md`, `INSIGHTS.md`, the spec and the plan
   (≈ 25–30k tokens of identical reading per call before touching code).
3. **Clarification round cost as much as the draft** (58k vs 72k) for a
   mechanical edit of 5 answers into the spec.
4. **architecture-reviewer: 83.5k tokens in only 9 tool calls** — the two
   preloaded skills plus a full diff read; cheap in time (41 s) but heavy in
   tokens.
5. **plan-verifier re-ran the full server suite** (151 s) minutes after
   test-writer ran the same suites with no file changes in between.

## Actions for the next run

1. `implementation-planner`: pass "Context (current system)" from the spec as
   the starting evidence and cap exploration (brief: "verify, don't
   rediscover"; `maxTurns: 30` → 20 in `.claude/agents/implementation-planner.md`).
2. `/run-plan`: preload once — the orchestrator passes a ≤ 40-line digest of
   AGENTS.md + INSIGHTS entries relevant to the plan in each implementer brief
   (`.claude/skills/run-plan/SKILL.md`, step 1).
3. Clarification answers: the orchestrator records them, then calls
   `spec-creator` only when an answer changes scope (new AC), not for a
   mechanical fill-in (`.claude/agents/spec-creator.md`, final message).
4. `plan-verifier`: reuse test-writer's results when `git diff` since its
   commit is empty; run only typecheck + changed suites
   (`.claude/agents/plan-verifier.md`, Rules).
5. Keep concurrency at 2; no rate-limit errors seen, but the next run should
   be measured in `deep` mode on a local machine (transcripts on disk) to get
   cache-read share.
