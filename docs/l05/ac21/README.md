# L05 — Project Context Folder in action (AC-21 demo)

Spec: [`specs/2026-12-05-project-context-folder/spec.md`](../../../specs/2026-12-05-project-context-folder/spec.md) · verification: [`verification.md`](../../../specs/2026-12-05-project-context-folder/verification.md) (31 PASS).

Setup: `docs/architecture-invariants.md` (INV-1: route files must not import the db layer) merged to `main` in PR #52; demo PR #53 (DO NOT MERGE) adds `GET /repos/:id/stats`, which queries `app.container.db` in a route without workspace scoping. Run on a Mac, 2026-12-06, deepseek/deepseek-v4-flash via OpenRouter.

## 1. Project Context page — the `.md` files the repo offers

`/repos/:repoId/context` lists the docs matched by the glob (`**/{specs,docs,insights}/**/*.md`) on the default branch, with preview, token counts and "Used by N agents". View-only.
This screenshot was taken before the clone synced the new `main`, so it shows 30 files (20,730 tokens) and `architecture-invariants.md` is not in it yet; after the sync the list has 31 files (see step 2).

![Project Context page](0-project-context-page.png)

## 2. Attach the document to an agent — Agents → General Reviewer → Context

`architecture-invariants.md` checked: "1 of 31 attached", ~364 tokens, used by 1 agent. Only the path is stored, not the text.

![Context tab with the document attached](0b-agent-context-attached.png)

## 3. Review of PR #53 — the finding cites the document

CRITICAL at `server/src/modules/repos/routes.ts:37-47`: "This violates architecture invariant INV-1 …", with the suggested route → service → repository fix. One LLM call, 30.9 s, $0.0003, grounding 1/1.

![Finding citing INV-1](1-finding-inv1.png)

## 4. Run trace — Specs read

Configuration → **Specs read**: `docs/architecture-invariants.md · 343 tok` — the document was read at the PR base and injected as the untrusted `## Project context` block (no extra LLM call).

![Trace: Specs read](2-trace-specs-read.png)
