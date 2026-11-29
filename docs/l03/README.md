# L03 submission: Subagents + Intent Layer (lab) and Smart Diff (homework)

Demo video (2:31): [l03-homework-demo.mp4](./l03-homework-demo.mp4). It shows Smart Diff and the
reviewers running on the demo PR #36.

## Lab: Subagents + Intent Layer

Merged in [PR #32](https://github.com/Leed131/dev-digest/pull/32), following the instructor's prompts in order.

- **9 subagents** in [`.claude/agents/`](../../.claude/agents/README.md):
  - researcher, planner (plan mode), implementer, test-writer;
  - architecture-reviewer, security-reviewer, plan-verifier;
  - doc-writer, brainstorm.
  - Each agent lists its model, tools and the project skills it loads.
  - The fail-closed hook `.claude/hooks/agent-guard.mjs` limits write access per profile (tests, docs, readonly, verify).
- **Intent Layer:**
  - the `review_intent` feature model;
  - the `pr_intent` table;
  - `GET/POST /pulls/:id/intent`;
  - intent-scoped review context;
  - the Intent card on the PR Overview.
- **Prompt logging:** a `prompt.assembled` event, controlled by `DEVDIGEST_PROMPT_LOG=off|summary|verbose`. Verbose works only outside production and only on loopback.
- **Self-review report:** [docs/self-review/l03-pr-self-review.md](../self-review/l03-pr-self-review.md).

## Homework: Smart Diff

Merged in [PR #34](https://github.com/Leed131/dev-digest/pull/34).

- Files of a PR are grouped by role: Core, Tests, Wiring, Docs, Boilerplate. Each group shows finding counters.
- Boilerplate is folded by default: lockfiles, generated files and `package.json`.
- File cards stay collapsed unless they hold findings.
- **Demo PR** [#36](https://github.com/Leed131/dev-digest/pull/36) (`demo/smart-diff-timeouts-v2`) carries intentional bugs in `server/src/platform/durations.ts`. **Do not merge.**
- **Self-review report:** [docs/self-review/l03-homework-pr-self-review.md](../self-review/l03-homework-pr-self-review.md).

### Follow-up fixes after comparing with the instructor's design

| PR | Change |
|---|---|
| [#37](https://github.com/Leed131/dev-digest/pull/37) | Single Smart Diff header; `package.json` → boilerplate; plural "1 file" |
| [#38](https://github.com/Leed131/dev-digest/pull/38) | Overview: PR brief card; Intent card moved to Overview |
| [#39](https://github.com/Leed131/dev-digest/pull/39) | Compact Overview grid (brief, Intent, Blast radius placeholder) |
| [#40](https://github.com/Leed131/dev-digest/pull/40) | Collapsed file cards; English-only intent; Description removed |
| [#41](https://github.com/Leed131/dev-digest/pull/41) | English-only review findings (retry guard); FindingCard border warning fixed |
| [#42](https://github.com/Leed131/dev-digest/pull/42) | Intent classifier shows a clear failure reason (structured output, rate limit, auth, …) |

Note: free and `:batch` OpenRouter models fail strict structured output, so Intent uses
`deepseek/deepseek-v4-flash`.
