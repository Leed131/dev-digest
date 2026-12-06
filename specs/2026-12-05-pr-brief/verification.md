# Verification matrix — 2026-12-05-pr-brief (plan-verifier)

- **Agent:** plan-verifier (Sonnet; run as `general-purpose` + "follow `.claude/agents/plan-verifier.md`", the type is not registered in this cloud session). Read-only.
- **Range:** `77d10b5..e4f99cf` on `claude/project-thread-z1vkyi` — `77d10b5` is the spec + plan + cross-model review commit, before any code; the first code commit is `e1a8da1` (T1).
- **Commits:** T1 e1a8da1 · T2 d8ea92b · T3 0b3b6a7 · T4 b0c14ed · T5 eb5fded · T6 bfaeaf9 · T7 e931a85 · T8 41be6a8 (+ d7a488a layout) · T9 1856f76 · T10 e4f99cf · review fixes bd4e459, 9686351, 52ff1eb, 4162194, 352c040, 696cfeb, 9cf6d10 · insights 539d09c, 21abcec.
- **Verdict: COMPLETE (merge OK)** — 41 PASS, 1 PARTIAL (AC-26), 0 FAIL, 0 NOT TESTED.

Test paths: server tests in `server/test/`; `OV` = `OverviewTab.test.tsx`; `BLK` = `PrBriefBlock.test.tsx`; `RISK` / `FOC` = `BriefRiskAreas.test.tsx` / `BriefReviewFocus.test.tsx`; `DT` = `DiffTab.test.tsx`; `DVH` = `components/diff-viewer/helpers.test.ts`. Every test was found by grepping `AC-n`.

## Matrix AC → task → test → commit

| AC | Criterion (short) | Task | Test(s) | Commit | Status | Note |
|---|---|---|---|---|---|---|
| 1 | Brief block replaces heuristic card; Run Review stays reachable | T8 | OV "AC-1, AC-2"; BLK "AC-1" | 41be6a8 | PASS | Run Review in the PR header |
| 2 | No brief → Generate, no call on load | T8, T5 | OV "AC-1, AC-2"; BLK "AC-2"; brief.it "AC-12/22/26/27" | 41be6a8, eb5fded | PASS | live: no LLM request on load |
| 3 | Generate yields what/why summary | T4, T8 | brief-service "AC-3/14/21"; OV "AC-13" | b0c14ed, 41be6a8 | PASS | real-model quality checked by the user's demo |
| 4 | Risks + focus, Intent and Blast next to it or missing list | T8 | BLK "AC-4" ×2 | 41be6a8, d7a488a | PASS | |
| 5 | Every risk has title + file | T1 | brief-contract "AC-5" | e1a8da1 | PASS | |
| 6 | Every focus item file:line + reason | T1 | brief-contract "AC-6" | e1a8da1 | PASS | |
| 7 | Drop refs outside PR files ∪ blast map (normalised) | T2 | brief-helpers "AC-7" ×3; brief-service "AC-7/27/28" | d8ea92b, b0c14ed | PASS | live: `dropped_refs=2` |
| 8 | Drop a risk without refs | T2 | brief-helpers "AC-8" | d8ea92b | PASS | |
| 9 | Focus click opens `?tab=diff` on the file | T7, T9 | DT "AC-9" ×4; RISK/FOC click tests | e931a85, 1856f76 | PASS | live: `?tab=diff&file=…context.ts&line=5` |
| 10 | Scroll to the exact line in a hunk | T7 | DVH "AC-10" ×2; DT "AC-9 scrolls" | e931a85 | PASS | jsdom asserts `scrollIntoView` |
| 11 | Outside hunk → nearest line, else top | T7 | DT "AC-11" ×3 | e931a85 | PASS | |
| 12 | Reload renders stored brief, no call | T4, T5, T6 | brief.it "AC-12/22/26/27"; BLK/OV | b0c14ed, eb5fded, bfaeaf9 | PASS | live: no request on reload |
| 13 | Refresh regenerates, no intent re-detect | T4, T8 | OV "AC-13"; BLK "AC-13"; brief-service (`intent.detect` 0 calls) | b0c14ed, 41be6a8 | PASS | |
| 14 | Exactly one call, zero retries, timeout | T4 + review | brief-service "AC-3/14/21"; llm-single-call ×4 | b0c14ed, bd4e459, 9686351 | PASS | review round-1 MAJORs fixed |
| 15 | One log line `llm_calls=1`, tokens, cost | T4 | brief-service "AC-15" | b0c14ed | PASS | live line recorded below |
| 16 | Input ≤ 8,000, output ≤ 1,500 | T2, T4 | brief-helpers "AC-16" | d8ea92b | PASS | live input 726 tokens, `max_tokens=1500` |
| 17 | Trim order | T2 | brief-helpers "AC-17" ×2 | d8ea92b | PASS | |
| 18 | No hunk bodies | T2 | brief-helpers "AC-18" | d8ea92b | PASS | live: `hunk=false` |
| 19 | Invalid output → nothing stored, previous kept, retry | T4, T6, T8 | brief-service "AC-19" ×2; BLK "AC-19" ×2 | b0c14ed, 41be6a8 | PASS | |
| 20 | Contract fields in both copies | T1 | brief-contract "AC-20" | e1a8da1 | PASS | `diff` of the two copies: identical |
| 21 | `risk_brief` feature model | T4 | brief-service "AC-3/14/21" | b0c14ed | PASS | |
| 22 | One row per PR with metadata, head read at start | T1, T3, T4 | brief-contract "AC-22"; brief-service "AC-22"; brief.it | e1a8da1, 0b3b6a7, b0c14ed | PASS | |
| 23 | Head moved → `stale=true` | T2, T4 | brief-helpers "AC-23"; brief.it "AC-23" | d8ea92b, b0c14ed | PASS | |
| 24 | Stale notice + regenerate, no auto call | T8 | BLK "AC-24" | 41be6a8 | PASS | |
| 25 | Coalesce in-flight requests | T4 | brief-service "AC-25" ×2 | b0c14ed | PASS | per process (INSIGHTS 352c040) |
| 26 | Specs from reviewing agents, else enabled agents | T3, T4 | brief.it "AC-26" | 0b3b6a7, b0c14ed | PARTIAL | passes on Postgres; not exercised live (cloud clone could not resolve the base branch) — the user's demo covers it |
| 27 | No specs → generate, list "specs" | T2, T4 | brief-helpers "AC-27/28"; brief-service; brief.it | d8ea92b, b0c14ed | PASS | |
| 28 | Intent absent / blast degraded → listed with reason | T2, T4 | same + 52ff1eb | d8ea92b, b0c14ed, 52ff1eb | PASS | |
| 29 | Untrusted text fenced | T2 | brief-helpers "AC-29" | d8ea92b | PASS | fencing tested; model obedience not unit-testable |
| 30 | Caps 8 / 6 | T2 | brief-helpers "AC-30" | d8ea92b | PASS | |
| 31 | VerdictBanner from latest review | T8 | OV "AC-31"; BLK "AC-31" | 41be6a8 | PASS | |
| 32 | No review → banner hidden | T8 | BLK "AC-32" | 41be6a8 | PASS | |
| 33 | Risk expands to explanation | T9 | RISK "AC-33" | 1856f76 | PASS | |
| 34 | Risk click opens its file | T9 | RISK "AC-34" | 1856f76 | PASS | |
| 35 | Not-in-diff notice + GitHub link, no navigation | T9 | RISK "AC-35" ×2; FOC "AC-35" | 1856f76 | PASS | |
| 36 | Skeleton while generating | T8 | BLK "AC-36" | 41be6a8, 4162194 | PASS | |
| 37 | Labels from `brief.json` | T6 | BLK "AC-37" | bfaeaf9 | PASS | |
| 38 | Keyboard, aria-expanded, severity not by colour only | T9 | RISK/FOC "AC-38" | 1856f76 | PASS | |
| 39 | Brief's own cost/tokens | T8 | BLK "AC-39" ×2 | 41be6a8 | PASS | |
| 40 | 404 other workspace; 422 no files, no call | T3–T5 | brief-service "AC-40" ×2; brief.it "AC-40" ×2 | 0b3b6a7, b0c14ed, eb5fded | PASS | |
| 41 | Merged PR can regenerate | T4, T5 | brief.it "AC-41" | eb5fded | PASS | |
| 42 | Long path truncated, full text kept | T9 | RISK/FOC "AC-42" | 1856f76 | PASS | |

## Verification commands (run by the orchestrator, 2026-12-05)

| Command | Result |
|---|---|
| `cd server && pnpm typecheck` | OK |
| `cd server && pnpm exec vitest run` (Docker up, `.it` suites ran) | 500 tests: 499 passed, 1 failed — `project-context-ac.it.test.ts` AC-13, a pre-existing L05 lab test, flaky under full-suite load; 7/7 twice when run alone; touches no brief file |
| `cd client && pnpm typecheck && pnpm test` | OK; 58 files, 328 tests passed |
| `cd reviewer-core && npm run typecheck && npm test` | OK; 93 passed |
| `diff server/…/contracts/brief.ts client/…/contracts/brief.ts` | identical |
| Live check: real API + Next.js + Postgres, LLM replaced by a local OpenAI-compatible fake (brief built from the prompt's own file list + 2 invented paths) | PR #48 and #54: POST → 200; one request per generation, `max_tokens=1500`, no hunk text; `pr_brief.generate … status=ok llm_calls=1 tokens_in=304 tokens_out=367 cost_usd=0.003544 input_tokens=726 trimmed=none dropped_refs=2 model=gpt-4.1`; reload → no request; Review focus click → `?tab=diff&file=…&line=5`, file open |

## Open rows

None block merge. AC-26 PARTIAL (live spec attachment) and real-model output quality are left for the user's local demo; the stale state after a new commit is covered by `brief.it` "AC-23".

## Out-of-plan changes

Review-fix commits (`[review #1-n]`, all relate to AC-14/28/36/37) and INSIGHTS-only commits. `PrBriefCard/` removed as planned in T8.
