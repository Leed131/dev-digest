# L05 homework — PR Why + Risk Brief

**Demo video:** [demo.mp4](demo.mp4) (HEVC, native 3456×1916, ~1:39). Recorded on the Mac against demo PR #54 `[DO NOT MERGE]`.

## What it shows

1. PR #54 Overview: one verdict banner (findings, blockers, PR score, the brief's own cost), the model-written summary, **Intent** with **Risk areas** chips, **Blast radius**, and **Review focus — read these first**.
2. One model call per brief (`pr_brief.generate … llm_calls=1 …` in the API log), cached by head SHA; refresh regenerates.
3. A focus item or a risk opens Files changed on the exact file and line.
4. A spec attached through Project Context (`client/specs/run-cost.md`) shows up as a risk.

## Why the model gets facts, not the raw diff

> Модель отримує вже пораховані факти (intent, підсумок blast radius, статистику diff, спеки), а не сирий diff, бо так вхід малий і передбачуваний (до 8 000 токенів, один виклик, дешево), а кожен ризик спирається на перевірені дані з посиланням на файл, тож модель не вигадує ризиків із коду, який не зрозуміла.

In English: the model receives precomputed facts (intent, blast radius summary, diff stats, specs) instead of the raw diff, so the input is small and predictable (up to 8,000 tokens, one call, cheap), and every risk rests on checked data with a file reference, so the model does not invent risks from code it did not understand.

## SDD artifacts

| Step | Artifact |
|---|---|
| Spec (spec-creator, 42 EARS ACs, Approved) | [spec.md](../../../specs/2026-12-05-pr-brief/spec.md) |
| Plan (implementation-planner, 10 tasks with AC-IDs) | [plan.md](../../../specs/2026-12-05-pr-brief/plan.md) |
| Cross-model plan review + architecture review | [review.md](../../../specs/2026-12-05-pr-brief/review.md) |
| Plan-verifier (41 PASS, 1 PARTIAL, 0 FAIL) | [verification.md](../../../specs/2026-12-05-pr-brief/verification.md) |
| pr-self-review (0 CRITICAL, READY; round 2 = design match) | [l05-homework-pr-self-review.md](../../self-review/l05-homework-pr-self-review.md) |

## Pull requests

- #55 — the feature (merged into the L05 lab branch, PR #51).
- #56 — Overview matched to the design (merged into the same branch).
- #54 — demo PR, **do not merge**.

Screenshots: [design-match/](design-match/), [overview-brief.png](overview-brief.png), [review-focus.png](review-focus.png), [files-changed-after-click.png](files-changed-after-click.png).
