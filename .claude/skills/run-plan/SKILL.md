---
name: run-plan
description: Executes an APPROVED implementation plan (specs/<NNN-slug>/plan.md) through the SDD pipeline — implementer task by task with one commit per task, then test-writer ∥ architecture-reviewer, then the read-only plan-verifier matrix AC → task → test → commit. Run manually with /run-plan <path to plan.md> after the user approved the spec and the plan.
disable-model-invocation: true
metadata:
  version: "1.0.0"
---

# run-plan — execute an approved plan through the pipeline

A Workflow skill that orchestrates subagents; it holds no coding rules itself.
The pipeline before it is `spec-creator → spec.md` (what/why) and
`implementation-planner → plan.md` (how/order).

## Preconditions (stop if any fails)

1. Argument is a path to `plan.md`; the spec it names exists.
2. Spec status is `Clarified` or `Approved` and contains no
   `[NEEDS CLARIFICATION]`.
3. The user approved the plan in this conversation (or the plan header says
   `Approved`). Without approval: show the plan summary and ask, do not start.
4. Every task in the plan has a `Covers (AC-ID)` value and every `must` AC
   appears in "AC coverage". Otherwise send it back to `implementation-planner`.
5. Working tree is clean and you are on a feature branch (not `main`).

## Budget guard (before a long run)

- Check the plan size: more than ~12 tasks → propose splitting into phases.
- Models: `implementer`, `test-writer`, `architecture-reviewer`,
  `plan-verifier` run on Sonnet; only `implementation-planner` (and
  `brainstorm`, `security-reviewer`) use Opus. Do not override upward.
- First runs: at most 2 subagents in parallel; e2e flows only for the ACs that
  need a browser, once at the end. Never skip all checks — typecheck and unit
  tests always run, otherwise the pipeline itself cannot be judged.
- Limits depend on the plan and model: watch the usage dashboard, not a fixed
  number.

## Steps

1. **Implement, one task at a time.** First build one digest (≤ 40 lines) of
   the root/module `AGENTS.md` rules and the `INSIGHTS.md` entries the plan
   cites, and reuse it in every brief (retro 2026-12-05: three implementer
   calls re-read the same files). For each task `T<n>` in order (or a group
   of tasks in one module), call `implementer` with: spec path, plan path,
   the task row(s), the digest, and "do only T<n>".
   After it returns green typecheck/tests for touched modules, commit:
   `git commit -m "<type>(<scope>): <summary> [T<n>; AC-1, AC-3]"`. The task and
   AC-IDs in the message are what plan-verifier traces. A failing task stops
   the run and is reported; do not continue on a red build.
2. **Test and review in parallel** (max 2):
   - `test-writer` with the spec path (tests derive from the AC, named
     `AC-<n>: …`) and the plan's test plan → commit `test(<scope>): … [AC-…]`.
   - `architecture-reviewer` with the branch diff → Architecture Review.
   - `security-reviewer` only if the diff touches routes, adapters, auth,
     prompts or git.
   BLOCKER/MAJOR findings → back to `implementer` with the finding, one fix
   commit each, then re-review only the changed files.
3. **Verify (final, read-only).** Call `plan-verifier` with spec, plan, diff
   (`git diff main...HEAD`), commit list and the reports. It returns the
   matrix `AC → task → test → commit` and the open rows.
4. **Save artifacts** next to the spec: `review.md` (architecture + security
   summary) and `verification.md` (the matrix). Commit them as
   `docs(spec): pipeline reports for <NNN-slug>`.
5. **Report** to the user: verdict, open rows (they block merge), commits, and
   a reminder to run `/workflow-retro deep` for the cost retrospective.

## Rules

- Subagents get paths and short briefs, not pasted files (saves duplicated
  context; see workflow-retro).
- Never push, open or merge a PR from this skill; `/pr-self-review` and the
  hook gate that step.
- If an agent type is not callable by name yet (agents added mid-session are
  loaded on restart), run `general-purpose` with the same model and "follow
  `.claude/agents/<name>.md` exactly", and say so in the report.
