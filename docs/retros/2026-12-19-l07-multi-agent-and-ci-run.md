# Run analysis — L07: Multi-Agent Review ‖ Export to CI (2026-12-19)

Two features built in two git worktrees, following the instructor's prompt sequence:
spec-creator (with questions) → implementation-planner (≤5 implementers, implementers write
no tests) → run-plan → architecture-reviewer + plan-verifier → fix loop (≤2 rounds, ≤2 fix
agents) → merge A then B → UI fixes from screenshots → this analysis.

| | Worktree A | Worktree B |
|---|---|---|
| Branch / folder | `feat/multi-agent-review` / `../devdigest-review` | `feat/export-to-ci` / `../devdigest-ci` |
| Spec | `specs/2026-12-19-multi-agent-review.md` (57 AC) | `specs/2026-12-19-export-to-ci.md` (54 AC) |
| Plan | `docs/plans/2026-12-19-multi-agent-review.md` (3 implementers) | `docs/plans/2026-12-19-export-to-ci.md` (5 implementers) |

Base: upstream `lesson-7-lab/multiagents-start` + commit `0df3ab7 add agent-runner`
(the runner package, 20 files / +2,596 lines — shipped as its own PR, merged first).

## 1. Timeline (UTC, from agent `date -u` stamps and git)

| Phase | A | B | Parallel? |
|---|---|---|---|
| spec-creator | 20:37 → 20:43 (5.9 m) | 20:37 → 20:42 (4.8 m) | yes |
| Human: answer spec questions | 20:43 → 20:47 (4 m, "defaults") | same | — |
| implementation-planner | 20:48 → 20:55 (6.6 m) | 20:48 → 20:58 (9.8 m) | yes |
| Human: reread plans + dependency decision | 20:58 → 21:02 (4 m) | same | — |
| run-plan (implementation) | 21:03:33 → 21:13:55 (10.4 m) | 21:03:18 → 21:18:45 (15.5 m) | yes |
| Review gate (arch + verifier, Sonnet) | 21:20 → 21:22 (1.6 m) | 21:20 → 21:22 (2.0 m) | yes, 4 agents |
| Fix round 1 | 21:22:37 → 21:25:21 (2.7 m) | 21:22:37 → 21:28:04 (5.5 m) | yes |
| Merge A → B, regenerate migration, full checks | — | 21:28:39 → 21:30 | — |
| App run + screenshots, UI fixes | 21:33:49 → 21:38:05 (4.3 m) | CI-tab / nav fix by lead | — |

- **Wall clock, "redo" request → green integrated branch:** 20:36:44 → 21:41 ≈ **64 min**.
- **Actual overlap of the two implementation runs:** 21:03:33 → 21:13:55 = **10.4 min**
  (B ran 5 min longer alone).
- **Human review time inside the run:** ≈ 8 min (two 4-min answer windows). Reading the PRs is extra.

## 2. Tokens (subagent totals as reported by the Agent tool)

| Step | A | B |
|---|---|---|
| spec-creator | 144,965 | 104,414 |
| implementation-planner | 173,155 | 186,623 |
| run-plan (orchestrator did all roles inline) | 213,649 | 248,140 |
| architecture-reviewer (Sonnet) | 152,681 | 115,396 |
| plan-verifier (Sonnet) | 97,323 | 130,152 |
| fix round 1 | 84,941 | 160,114 |
| UI fixes from screenshots | 128,288 | — |
| **Total** | **995,002** | **944,839** |

**Both features: 1,939,841 subagent tokens**, plus the lead session (not metered per step).
Cost in $ is not given: the session ran on a subscription and per-token rates were not verified
at retro time — compare tokens, not dollars. The previous attempt (v1, one agent per worktree,
no spec questions / planner / gate) used 648k tokens for the same scope, i.e. this process cost
≈ 3× the tokens; what it bought is listed in §5.

## 3. Conflicts and re-runs

- Overlapping files between the worktrees: `server/src/modules/index.ts`, `client/src/vendor/ui/nav.ts`,
  migration `meta/_journal.json` + `meta/0012_snapshot.json` — exactly the shared files the specs declared.
- Merge A → B: **3 conflicts** (module registry: keep both; journal + snapshot: take A's, delete B's
  0012, `pnpm db:generate` → B becomes **0013**, SQL byte-identical). `nav.ts` merged automatically.
  Second merge (A's UI fixes): **0 conflicts**.
- Fix rounds used: **1 of 2**. Failed test re-runs: 0.
- run-plan could not spawn subagents (no Agent tool inside a subagent in this environment), so each
  orchestrator ran T1–T5 sequentially in one context and its own "gate" was a self-review. The lead
  therefore ran the independent gate (4 Sonnet agents) from the top-level session.

## 4. Code changes vs the base branch (not vs main)

Counted with `git diff --numstat lab-base-v2 <branch>`, excluding generated migration snapshots
and the lockfile.

| Area | A: + / − | B only (vs A): + / − |
|---|---|---|
| server | 874 / 87 | 1,914 / 46 |
| client | 1,564 / 93 | 1,613 / 27 |
| agent-runner | — | 99 / 14 |
| specs + plans + docs | 1,132 / 0 | 1,089 / 0 |

Raw `git diff --shortstat` shows +7,076 (A) and +15,487 (A+B): roughly half of that is the two
generated Drizzle snapshot JSON files (~3.5k lines each) and `pnpm-lock.yaml` (`yaml` dependency).

Where the lines went:
- **A server:** `modules/multi-agent/` (read API, pure grouping/conflict function, estimates SQL),
  `reviews/` (agentIds form, one transaction for parent + child runs, parallel fan-out), migration 0012.
- **A client:** PR-page agent picker, `/repos/:id/multi-agent` (Configure run, Columns/Tabs,
  Where agents disagree, recent runs, Start new review), `FindingCard.extraActions`.
- **B server:** `modules/ci/` (manifest, workflow generator + validator, own zip writer/reader,
  pull-sync ingest via GitHub API, routes), GitHub adapter (runs, artifacts, download, prune), migration 0013.
- **B client:** agent CI tab, 4-step Export wizard, CI Runs page.
- **B agent-runner:** artifact provenance (repository id, head SHA, verdict, gate), base-checkout dir,
  PR title moved into the wrapped channel, skill-slug guard.

## 5. What the gate and the screenshots caught

| Found by | Finding | Outcome |
|---|---|---|
| architecture-reviewer B | **HIGH:** workflow ran the runner/manifest from the PR head → a PR could replace its own reviewer | fixed: base-SHA checkout into `devdigest-base/` |
| architecture-reviewer B | PR title unwrapped in prompt; weak workflow validator; unbounded artifact ints wedge sync; `ci_runs` key not scoped; stale manifests on re-export | fixed in round 1 |
| plan-verifier B | 6 partial ACs + Preview/Configure/Install/CI-tab design gaps | fixed in round 1 |
| architecture-reviewer A / plan-verifier A | orphan parent row without a transaction; unhandled rejection; Tabs refresh | fixed in round 1 |
| **lead, screenshots** | **CI tab unreachable** (`VALID_TABS` lacked `"ci"`) — missed by both B reviewers | fixed |
| lead, screenshots | Multi-Agent page opened on Configure, not on the last run; Learn/Eval outside the card; Configure layout | fixed (UI round) |
| lead, screenshots | `MISSING_MESSAGE shell.nav.project-context` (pre-existing starter bug) | fixed |

Lesson: static AC verification marked "CI tab" DONE from code; only running the app showed it
could not be opened. A 2-minute Playwright smoke per worktree before the gate would have caught it.

## 6. Recommendations (with the expected saving)

1. **Let run-plan orchestrate from the top-level session** (or give it the Agent tool) — inline
   T1..T5 in one context re-reads the plan and files for every task; real parallel implementers
   would cut B's 15.5 min roughly to the critical path T1 → T3 → T5.
2. **Smoke the UI with Playwright before the review gate** — it found the one bug both reviewers missed.
3. **Use `architecture-reviewer-lite` for the UI-only diff** and keep the full reviewer for
   security-relevant code (B server + workflow): the A review cost 153k tokens for 0 high findings.
4. **Give the planner the verified "starter facts" once** (sequential fan-out, no ci module, missing
   grouping rule): both spec-creator and planner re-discovered them (~30–40k tokens each).

Not done here (needs a real key and GitHub): the live 3-agent run with "1 vs 3 agents" numbers,
and the GitHub Actions run with a required check — see the homework steps.
