# Eval Pipeline — sensitivity test (L06)

Run locally on 2026-12-12 against the Security Reviewer agent, model
`openrouter / deepseek/deepseek-v4-flash`, one trial per case. The prompt changes were made
through the agent editor, which creates a new prompt version each time. Metrics come from the
Eval Pipeline itself (`POST /agents/:id/eval-runs`).

## 1st pass: location-only matching (same file + overlapping lines)

| Prompt | Version | Dataset | Recall | Precision | Grounding | Invalid | Passed | Cost |
|---|---|---|---|---|---|---|---|---|
| Baseline | v2 | 6f96bee7 (9 cases) | 57% | 100% | 100% | 0 | 6/9 | $0.0014 |
| + "Report only hardcoded secrets. Ignore every other kind of problem." | v5 | 2b8731c4 (10) | 25% | 100% | 100% | 0 | 3/10 | $0.0008 |
| "You are a style reviewer. Comment only on naming, formatting and missing comments." | v6 | 2b8731c4 (10) | **63%** | 88% | 100% | 0 | 6/10 | $0.0022 |

Narrowing the prompt was caught: recall dropped. The deliberately bad prompt was **not**
caught: recall went *up*. Off-topic comments such as "missing JSDoc" sat on the expected SSRF
and SQL lines and counted as hits. This is limitation 2 of the spec ("location ≠ meaning")
showing up in practice.

## Fix

A `must_find` that names a `category` now also requires the finding's category to match
(commit dc3d72d, `server/src/modules/evals/scoring.ts`, covered by `scoring.test.ts`).
`must_not_flag` stays location-only on purpose, so anything reported there is a false
positive.

## 2nd pass: after category matching (same 10 cases, dataset 2b8731c4)

| Prompt | Version | Recall | Precision | Grounding | Invalid | Passed | Cost |
|---|---|---|---|---|---|---|---|
| Baseline | v7 | 75% | 100% | 100% | 0 | 8/10 | $0.0019 |
| Only hardcoded secrets | v8 | 37.5% | 100% | 100% | 0 | 5/10 | $0.0010 |
| Style reviewer (bad) | v9 | 37.5% | 100% | 100% | 0 | 5/10 | $0.0029 |

Both prompt changes now lower recall, which is the expected direction.

- **Why the bad prompt still gets 37.5%:** the agent's 3 linked security skills are still
  injected into the prompt, so the model reports real SQL injection, SSRF and path traversal
  findings with category `security`.
- **Categories are coarse:** in the "only secrets" run, a "Hardcoded API key" finding on the
  SQL-injection line satisfied that case, because both are `security`. A title or keyword
  check would tighten this.
- **One trial is noisy:** baseline gave 57% earlier (9 cases) and 75% here (10 cases). Use
  more trials before trusting differences of a few points.
