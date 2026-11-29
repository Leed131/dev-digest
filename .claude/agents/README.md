# DevDigest subagents

Map of the project subagents in `.claude/agents/`. Each agent is one Markdown
file with YAML frontmatter; the body is its system prompt. This README does not
repeat the prompts — open the file for the full rules.

Claude Code loads these files at session start (restart the session after
adding one). Call an agent explicitly with `@<name>` or let the main session
delegate by `description`.

## Agents

| Agent | Responsibility | Write access | Tools | Model | Input | Output |
|---|---|---|---|---|---|---|
| [researcher](researcher.md) | Facts from the repo or external sources, honest gaps | no | Read, Grep, Glob, WebSearch, WebFetch | sonnet | a concrete question | Research report (findings + evidence + "Not found") |
| [planner](planner.md) | Turns requirements into a Development Plan aligned with modules, skills, INSIGHTS and constraints | no (`permissionMode: plan`) | Read, Grep, Glob, WebFetch | opus | requirement / spec / research report | Development Plan |
| [implementer](implementer.md) | Executes the approved plan in server/client/reviewer-core, runs existing checks, self-checks own diff | yes | Read, Grep, Glob, Edit, Write, Bash | sonnet | Development Plan | Implementation Report + code changes |
| [test-writer](test-writer.md) | UI and backend tests for new behaviour, runs them | tests only (hook `tests`) | Read, Grep, Glob, Edit, Write, Bash | sonnet | plan "Test plan" + Implementation Report | Test Report |
| [architecture-reviewer](architecture-reviewer.md) | Onion layering, client structure, reviewer-core purity, vendored drift | no (`plan`, hook `readonly`) | Read, Grep, Glob, Bash | opus | diff + Implementation Report | Architecture Review (BLOCKER/MAJOR/MINOR, PASS / CHANGES_REQUESTED) |
| [plan-verifier](plan-verifier.md) | Checks the plan was delivered, with evidence | no (`plan`, hook `verify`) | Read, Grep, Glob, Bash | sonnet | plan + requirement + diff + reports | Verification Matrix (PASS/PARTIAL/MISSING, COMPLETE / INCOMPLETE) |
| [doc-writer](doc-writer.md) | Docs in the right place with mermaid | docs only (hook `docs`) | Read, Grep, Glob, Edit, Write | sonnet | plan + Verification Matrix | Doc Report |
| [brainstorm](brainstorm.md) | 2-4 options before planning | no (`plan`) | Read, Grep, Glob, WebFetch | opus | an open problem | Options + criteria + recommendation |
| [security-reviewer](security-reviewer.md) | Exploitable issues; run only when the diff touches routes, adapters, auth, prompts or git | no (`plan`, hook `readonly`) | Read, Grep, Glob, Bash | opus | diff + Implementation Report | Security Review (severity + confidence) |

## Pipeline

```mermaid
flowchart LR
  B[brainstorm] -- options --> P[planner]
  R[researcher] -. facts .-> P
  P -- Development Plan --> I[implementer]
  I -- diff + Impl Report --> A[architecture-reviewer]
  I -- diff + Impl Report --> T[test-writer]
  I -. optional .-> S[security-reviewer]
  A -- review --> V[plan-verifier]
  T -- Test Report --> V
  S -.-> V
  V -- matrix --> D[doc-writer]
```

Artifacts between agents are short Markdown documents with file-path references,
not pasted code: the next agent re-reads only what it needs.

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

Residual risk: `vitest` executes test code, so a test file written by
test-writer can still run arbitrary code. Accepted; review test diffs.

## Sources behind planner and implementer

| # | Practice | Source | Where it is applied |
|---|---|---|---|
| 1 | Least privilege: allowlist `tools`, deny the rest | [Claude Code — Sub-agents, "Restrict which tools a subagent can use"](https://code.claude.com/docs/en/sub-agents); OWASP Agentic Top 10 ASI02/ASI03 ([summary](https://goteleport.com/blog/owasp-top-10-agentic-applications)) | `tools` / `disallowedTools` in all three files; planner and researcher have no Write/Edit/Bash |
| 2 | Read-only planning mode | Sub-agents, "Examples" (planner with `permissionMode: plan`) | `planner.md` frontmatter |
| 3 | Description says what + when, "use proactively" | Sub-agents, "Understand automatic delegation" | `description` of every agent |
| 4 | Explore → plan → implement as separate phases | [Claude Code best practices, "Explore first, then plan, then code"](https://www.anthropic.com/engineering/claude-code-best-practices) | planner never writes; implementer requires an approved plan |
| 5 | Fresh context: restate key rules in the agent, return a condensed summary | Sub-agents, "Manage subagent context"; [Effective context engineering, "Sub-agent architectures"](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) | "Constraints you must respect" (planner), "Hard limits" (implementer), word limits on outputs |
| 6 | Just-in-time context: pass file paths, not contents | Effective context engineering, "Just-in-time context" | "Reference files by path" rule in both outputs |
| 7 | Model tiering: strong model for judgment, mid model for execution | Sub-agents, "Choose a model"; [HumanLayer, Skill Issue: Harness Engineering](https://humanlayer.dev/blog/skill-issue-harness-engineering-for-coding-agents) | planner `opus`, implementer `sonnet`, researcher `sonnet` |
| 8 | Preload skills that must always apply | Sub-agents, "Preload skills into subagents" | implementer `skills:` (onion, UI architecture, engineering-insights); other skills mapped per step |
| 9 | Give the agent a runnable check; show only errors | Claude Code best practices, "Give Claude a way to verify its work"; HumanLayer, "Verification and back-pressure" | implementer Procedure step 4 (typecheck + unit tests per module) |
| 10 | Independent review in a fresh context | Claude Code best practices, "Add an adversarial review step" | implementer does not review architecture/security; separate reviewer agents do |
| 11 | Stop conditions | [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) | `maxTurns` in every file; implementer reports `BLOCKED` instead of redesigning |
| 12 | Plan must match the rules the executor follows | Project rule (root `AGENTS.md`, skills catalog) | planner table "Skills implementer will apply" |
| 13 | Untrusted content is data | Lesson L03 (lethal trifecta), OWASP ASI01 | "Untrusted inputs" rule in every agent |
| 14 | Enforce limits in code, not prompt text: PreToolUse hooks in subagent frontmatter, deny by default, fail closed | Sub-agents, "Define hooks for subagents"; Permissions docs (path rules, precedence) | `.claude/hooks/agent-guard.mjs`, `hooks:` of test-writer, doc-writer and the reviewers |
| 15 | Review against the spec; give the agent a check to run | Claude Code best practices, "Give Claude a way to verify its work" | plan-verifier matrix with evidence, test-writer "Would fail if" column |
| 16 | Test behaviour, not implementation | Testing Library guiding principles; Fowler, TestCoverage; Stryker mutation testing | test-writer rules |
| 17 | Dependency rule | Uncle Bob, Clean Architecture | architecture-reviewer checklist |
| 18 | Documentation types and diagrams | Diataxis; Write the Docs, docs-as-code; C4 model; GitHub mermaid docs | doc-writer routing and diagrams |
