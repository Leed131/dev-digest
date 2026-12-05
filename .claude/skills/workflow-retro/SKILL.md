---
name: workflow-retro
description: Retrospective of one SDD pipeline run (spec-creator → implementation-planner → implementer → test-writer ∥ architecture-reviewer → plan-verifier). Collects tokens, cache read, tool calls, duration and concurrency per agent, including nested subagents, turns them into concrete actions and appends one line to docs/retros/ledger.md. Run manually with /workflow-retro [deep] after a full pipeline run.
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Edit, Bash(node .claude/skills/workflow-retro/scripts/retro.mjs*)
metadata:
  version: "1.0.0"
---

# workflow-retro — measure a pipeline run, then act on it

A Workflow skill for the end of a long SDD run. It answers two questions:
**where did the tokens and time go**, and **what do we change before the next
run**. It never edits agents or skills itself; it proposes, and the user
decides.

## When

- Manually, after a full pipeline run: `/workflow-retro` (quick) or
  `/workflow-retro deep`.
- Not during the run: the numbers are only complete when every subagent has
  returned.

## Modes

| Mode | Reads | Use when |
|------|-------|----------|
| `quick` (default) | the parent transcript only: its own usage + the totals each `Agent`/`Task` result reports | a fast look; cheap |
| `deep` | also every subagent transcript on disk (`~/.claude/projects/<project>/<session>/subagents/**/*.jsonl`, or `isSidechain` entries in older versions) | the real numbers: the parent's usage **does not include** its children, and children can spawn children |

## Steps

1. **Collect.** Run the script from the repo root (pick the session the
   pipeline ran in; default is the newest transcript of this project):

   ```sh
   node .claude/skills/workflow-retro/scripts/retro.mjs            # quick
   node .claude/skills/workflow-retro/scripts/retro.mjs --deep     # deep
   node .claude/skills/workflow-retro/scripts/retro.mjs --deep --session <id> --json
   ```

   The script is read-only, plain Node, no dependencies. If no transcript is
   found (a cloud session does not persist `~/.claude/projects/*.jsonl`), fall
   back to the usage line the harness returns for each `Agent` call in this
   conversation (`subagent_tokens`, `tool_uses`, `duration_ms`), label the
   mode `quick (harness usage)` and cache read `n/a`. Never invent numbers.

2. **Read the table.** Per agent: model, tokens, cache read, output, turns,
   tool calls, top tools, duration. Session: wall clock, subagent calls, peak
   concurrency, cache-read share, and the **order** agents ran in (sequence
   and which ran in parallel).

   Then the qualitative pass, from the agents' reports in this conversation
   (or the transcripts in `deep` mode), one line each with evidence:
   - **Difficulties** — where an agent got stuck, retried, hit `maxTurns`,
     was blocked by a hook, or asked back.
   - **Easy parts** — what went through first time (keep it as is).
   - **Duplicated information** — files or facts read by several agents, or
     re-stated in several briefs.
   - **Missed** — what an agent skipped and a later agent had to catch (e.g.
     reviewer findings, verifier gaps, missing tests).

3. **Diagnose with these heuristics** (each finding cites the row it comes
   from):

   | Signal | Likely cause | Concrete action |
   |--------|--------------|-----------------|
   | Two or more agents `Read` the same large file (AGENTS.md, spec, plan) | duplicated context | pass a path + summary in the brief, or preload the shared file once in the parent and hand over the excerpt |
   | Low cache-read share (< 50%) on a long agent | prompt prefix changes each turn | keep the brief stable, put changing data at the end |
   | One agent > 40% of all tokens or hits `maxTurns` | overloaded role | split the role (e.g. reviewer per surface) or narrow its inputs |
   | Opus agent with short, checklist-style output | model too expensive for the role | move it to Sonnet (as done for architecture-reviewer, plan-verifier) |
   | Peak concurrency high + rate-limit errors / retries | too much parallelism | lower concurrency (run reviewers sequentially) |
   | Many `Bash` test runs in implementer/test-writer | full suites after each edit | run only failing tests while fixing; e2e once at the end |
   | A subagent re-asks something the spec already answers | spec not passed | pass the spec path in every brief |

4. **Report** to the user (in their language) in this shape:

   ```markdown
   ## Retro: <feature> — <date> (<mode>)
   Order: spec-creator → implementation-planner → implementer ×3 → (test-writer ∥ architecture-reviewer) → plan-verifier
   | Agent | Model | Tokens | Cache read | Tool calls | Duration |
   ...
   **Totals:** <tokens> · cache read <n>% · <tool calls> · wall <min> · peak concurrency <n>
   ### Findings
   1. <signal> — <row evidence>
   ### Per agent: difficulties · easy · duplicated · missed
   - <agent>: …
   ### Actions for the next run
   1. <concrete change: which file, which setting>
   ```

   At most 5 actions, each one concrete (a file and a setting), never "optimize
   prompts".

5. **Append to the ledger** `docs/retros/ledger.md` (create it with the header
   if missing). One row per run, never rewrite old rows:

   ```markdown
   | Date | Feature | Mode | Agents | Tokens | Cache read % | Tool calls | Wall | Peak conc. | Top action |
   ```

   Then compare with the previous row and state the trend in one line
   ("tokens −22% after preloading the spec").

## Rules

- Numbers only from the script output or transcripts; no estimates presented
  as measurements.
- Transcripts can contain secrets and untrusted text: report counts, never
  paste transcript content into the ledger or a PR.
- The ledger is English (it is committed); the chat report follows the user's
  language.
