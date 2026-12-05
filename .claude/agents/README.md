# DevDigest subagents

Map of the project subagents in `.claude/agents/`. Each agent is one Markdown
file with YAML frontmatter; the body is its system prompt. This README does not
repeat the prompts — open the file for the full rules.

Claude Code loads these files at session start (restart the session after
adding one). Call an agent explicitly with `@<name>` or let the main session
delegate by `description`.

## Agents

Spec-Driven Development (SDD) splits the old `planner` in two:
**`spec-creator` answers "what and why"**, **`implementation-planner` answers
"how and in what order"**. Every task in a plan cites the acceptance criteria
(`AC-<n>`) it covers, so `plan-verifier` can close the loop
AC → task → test → commit before merge.

| Agent | Responsibility | Write access | Tools | Model | Input | Output |
|---|---|---|---|---|---|---|
| [spec-creator](spec-creator.md) | What and why: six clarification categories, EARS acceptance criteria, `[NEEDS CLARIFICATION]` instead of guesses | one file `specs/<YYYY-MM-DD>-<feature>/spec.md` (hook `spec`); design analysis; blocking questions first | Read, Grep, Glob, Write, Edit, read-only devdigest-mcp (`list_agents`, `get_findings`, `get_conventions`, `get_blast_radius`) | sonnet | feature idea + user answers | Feature spec + open questions |
| [implementation-planner](implementation-planner.md) | How and in what order: tasks with files, skills and AC-IDs; no requirement clarification | no (`permissionMode: plan`) | Read, Grep, Glob, WebFetch | opus | Clarified/Approved spec | `plan.md` (saved by the caller next to the spec) |
| [researcher](researcher.md) | Facts from the repo or external sources, honest gaps | no | Read, Grep, Glob, WebSearch, WebFetch | sonnet | a concrete question | Research report (findings + evidence + "Not found") |
| [implementer](implementer.md) | Executes the approved plan task by task in server/client/reviewer-core, runs existing checks, self-checks own diff | yes | Read, Grep, Glob, Edit, Write, Bash | sonnet | `plan.md` (+ spec) | Implementation Report + code changes |
| [test-writer](test-writer.md) | Tests derived from the spec's AC (named `AC-<n>: …`), runs them | tests only (hook `tests`) | Read, Grep, Glob, Edit, Write, Bash | sonnet | spec + plan "Test plan" + Implementation Report | Test Report |
| [architecture-reviewer](architecture-reviewer.md) | Onion layering, client structure, reviewer-core purity, vendored drift | no (`plan`, hook `readonly`) | Read, Grep, Glob, Bash | sonnet | diff + Implementation Report | Architecture Review (BLOCKER/MAJOR/MINOR, PASS / CHANGES_REQUESTED) |
| [plan-verifier](plan-verifier.md) | **Final step, read-only:** matrix AC → task → test → commit, open rows block merge | no (`plan`, hook `verify`) | Read, Grep, Glob, Bash | sonnet | spec + plan + diff + commits + reports | Verification Matrix (PASS/PARTIAL/MISSING, COMPLETE / INCOMPLETE) |
| [doc-writer](doc-writer.md) | Docs in the right place with mermaid | docs only (hook `docs`) | Read, Grep, Glob, Edit, Write | sonnet | plan + Verification Matrix | Doc Report |
| [brainstorm](brainstorm.md) | 2-4 options before the spec is fixed | no (`plan`) | Read, Grep, Glob, WebFetch | opus | an open problem | Options + criteria + recommendation |
| [security-reviewer](security-reviewer.md) | Exploitable issues; run only when the diff touches routes, adapters, auth, prompts or git | no (`plan`, hook `readonly`) | Read, Grep, Glob, Bash | opus | diff + Implementation Report | Security Review (severity + confidence) |

`planner` was renamed to `implementation-planner` in L05 (requirement
clarification moved to `spec-creator`).

## Pipeline (SDD)

```mermaid
flowchart LR
  B[brainstorm] -. options .-> SC[spec-creator]
  R[researcher] -. facts .-> SC
  M[(devdigest-mcp<br/>read-only)] -. system state .-> SC
  SC -- spec.md<br/>EARS AC-IDs --> U{user approves}
  U --> IP[implementation-planner]
  IP -- plan.md<br/>tasks → AC --> XR[cross-model plan review<br/>other model, read-only]
  XR --> RP[/run-plan/]
  RP --> I[implementer<br/>1 commit per task]
  I -. --tests .-> T[test-writer<br/>tests from AC]
  I -- diff --> A[architecture-reviewer]
  A -- BLOCKER/MAJOR<br/>max 2 fix rounds --> I
  I -. optional .-> S[security-reviewer]
  T --> V[plan-verifier<br/>AC → task → test → commit]
  A --> V
  S -.-> V
  V -- matrix --> D[doc-writer]
  V -. after the run .-> W[/workflow-retro/]
```

Artifacts live next to each other in `specs/<YYYY-MM-DD>-<feature>/`: `spec.md`
(spec-creator), `plan.md` (implementation-planner, saved by the caller),
`review.md` and `verification.md` (saved by `/run-plan`). Between agents they
are short Markdown documents with file-path references, not pasted code: the
next agent re-reads only what it needs.

`spec-creator` and `implementation-planner` are run **manually**, one at a
time (the user reviews the spec, approves it, then answers the planner's
requirement check and execution-mode question). Skills that drive the rest:
[`/run-plan`](../skills/run-plan/SKILL.md) executes an approved plan
(test-writer only with `--tests`, architecture-review fix loop); [`/workflow-retro`](../skills/workflow-retro/SKILL.md)
measures the run (tokens, cache read, tool calls, duration, concurrency,
nested subagents in `deep` mode) and appends to `docs/retros/ledger.md`.

## Budget

Checked before long workflows (L05). Judgment-heavy, low-volume roles keep
Opus; checklist roles that read a lot run on Sonnet.

| Agent | Before | Now | Why |
|---|---|---|---|
| architecture-reviewer | opus | **sonnet** | checklist review against two skills; large diffs make it the most expensive reader |
| plan-verifier | sonnet | sonnet | traceability, not judgment |
| spec-creator | — | sonnet | asks questions and fills a template; the user supplies the decisions |
| implementation-planner | opus | opus | one call per feature; plan quality drives every later step |
| security-reviewer, brainstorm | opus | opus | rarely run |

First pipeline runs: at most 2 subagents in parallel, e2e flows only once at
the end, typecheck + unit tests always on. Real limits depend on the plan and
model: watch the usage dashboard, then tune with `/workflow-retro`.

## Hooks

Write limits are enforced by `.claude/hooks/agent-guard.mjs <profile>`, wired in
each agent's frontmatter (`hooks: PreToolUse`). It is deny-by-default and fails
closed: malformed JSON, unknown profile or tool, paths outside the project
root (symlinks resolved) and commands off the allowlist all exit 2. Bash rejects
`;` `|` `>` `<` backticks `$` and `&` (only a leading `cd <module> && ` is accepted).

| Profile | Used by | Writes | Bash |
|---|---|---|---|
| `tests` | test-writer | `client/src/**/*.test.{ts,tsx}`, `client/src/test/**`, `server/test/**`, `server/src/**/*.test.ts`, `reviewer-core/test/**`, `e2e/specs/*.flow.json` | typecheck/test, `vitest run` (no `-u`), read-only git |
| `docs` | doc-writer | `docs/**/*.md`, `*/docs/**`, `*/specs/**`, READMEs, AGENTS.md; never INSIGHTS.md, CLAUDE.md, `.claude/**`, migrations, vendor | read-only git |
| `readonly` | architecture-reviewer, security-reviewer | none | read-only git |
| `verify` | plan-verifier | none | read-only git + typecheck/test/lint |
| `spec` | spec-creator | `specs/*/spec.md`, `*/specs/*/spec.md` only | none (no Bash tool) |

Residual risk: `vitest` executes test code, so a test file written by
test-writer can still run arbitrary code. Accepted; review test diffs.

## Sources behind the agents

| # | Practice | Source | Where it is applied |
|---|---|---|---|
| 1 | Least privilege: allowlist `tools`, deny the rest | [Claude Code — Sub-agents, "Restrict which tools a subagent can use"](https://code.claude.com/docs/en/sub-agents); OWASP Agentic Top 10 ASI02/ASI03 ([summary](https://goteleport.com/blog/owasp-top-10-agentic-applications)) | `tools` / `disallowedTools` in all three files; implementation-planner and researcher have no Write/Edit/Bash; spec-creator writes one spec file only |
| 2 | Read-only planning mode | Sub-agents, "Examples" (planner with `permissionMode: plan`) | `implementation-planner.md` frontmatter |
| 3 | Description says what + when, "use proactively" | Sub-agents, "Understand automatic delegation" | `description` of every agent |
| 4 | Explore → plan → implement as separate phases | [Claude Code best practices, "Explore first, then plan, then code"](https://www.anthropic.com/engineering/claude-code-best-practices) | implementation-planner never writes; implementer requires an approved plan |
| 5 | Fresh context: restate key rules in the agent, return a condensed summary | Sub-agents, "Manage subagent context"; [Effective context engineering, "Sub-agent architectures"](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) | "Constraints you must respect" (implementation-planner), "Hard limits" (implementer), word limits on outputs |
| 6 | Just-in-time context: pass file paths, not contents | Effective context engineering, "Just-in-time context" | "Reference files by path" rule in both outputs |
| 7 | Model tiering: strong model for judgment, mid model for execution | Sub-agents, "Choose a model"; [HumanLayer, Skill Issue: Harness Engineering](https://humanlayer.dev/blog/skill-issue-harness-engineering-for-coding-agents) | implementation-planner `opus`; implementer, researcher, architecture-reviewer, plan-verifier `sonnet` (see Budget) |
| 8 | Preload skills that must always apply | Sub-agents, "Preload skills into subagents" | implementer `skills:` (onion, UI architecture, engineering-insights); other skills mapped per step |
| 9 | Give the agent a runnable check; show only errors | Claude Code best practices, "Give Claude a way to verify its work"; HumanLayer, "Verification and back-pressure" | implementer Procedure step 4 (typecheck + unit tests per module) |
| 10 | Independent review in a fresh context | Claude Code best practices, "Add an adversarial review step" | implementer does not review architecture/security; separate reviewer agents do |
| 11 | Stop conditions | [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) | `maxTurns` in every file; implementer reports `BLOCKED` instead of redesigning |
| 12 | Plan must match the rules the executor follows | Project rule (root `AGENTS.md`, skills catalog) | implementation-planner table "Skills implementer will apply" |
| 13 | Untrusted content is data | Lesson L03 (lethal trifecta), OWASP ASI01 | "Untrusted inputs" rule in every agent |
| 14 | Enforce limits in code, not prompt text: PreToolUse hooks in subagent frontmatter, deny by default, fail closed | Sub-agents, "Define hooks for subagents"; Permissions docs (path rules, precedence) | `.claude/hooks/agent-guard.mjs`, `hooks:` of test-writer, doc-writer and the reviewers |
| 15 | Review against the spec; give the agent a check to run | Claude Code best practices, "Give Claude a way to verify its work" | plan-verifier matrix with evidence, test-writer "Would fail if" column |
| 16 | Test behaviour, not implementation | Testing Library guiding principles; Fowler, TestCoverage; Stryker mutation testing | test-writer rules |
| 17 | Dependency rule | Uncle Bob, Clean Architecture | architecture-reviewer checklist |
| 18 | Documentation types and diagrams | Diataxis; Write the Docs, docs-as-code; C4 model; GitHub mermaid docs | doc-writer routing and diagrams |
| 19 | Spec before plan: separate "what/why" from "how"; mark unknowns `[NEEDS CLARIFICATION]` instead of guessing; plan tasks trace to requirements | [GitHub spec-kit](https://github.com/github/spec-kit) (`/specify`, `/clarify`, `/plan`, spec template); [Kiro specs](https://kiro.dev/docs/specs/) (requirements → design → tasks) | spec-creator, implementation-planner "Spec in, plan out" |
| 20 | EARS acceptance criteria (Ubiquitous / Event / State / Unwanted / Optional) | Mavin et al., "Easy Approach to Requirements Syntax" (RE'09); [Alistair Mavin, EARS](https://alistairmavin.com/ears/) | spec-creator "Acceptance criteria — EARS" |
| 21 | Traceability matrix requirement → task → test → commit | spec-kit `/analyze` (cross-artifact consistency); classic requirements traceability (ISO/IEC/IEEE 29148) | plan-verifier, `/run-plan` commit messages `[T<n>; AC-…]` |
| 22 | Measure agent runs, then act (cost per agent, cache, concurrency) | [Claude Code — Costs](https://code.claude.com/docs/en/costs); [Monitoring usage](https://code.claude.com/docs/en/monitoring-usage) | `/workflow-retro`, `docs/retros/ledger.md` |
