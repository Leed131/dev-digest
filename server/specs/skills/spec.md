# Spec — Skills for reviewer agents (L02)

Status: implemented on `claude/project-thread-iw099c`. Design reference:
`DevDigest Design (standalone) (3).html` → "Skills Lab — Skills",
"Agents — N1/N2 · Agent Editor · Skills", "Run Trace + Live Log — N10".

## Problem

A bare reviewer agent checks a diff formally and does not know the team's
rules. A **skill** is a named markdown rule set stored in the product database
and appended to an agent's prompt. Every skill costs tokens on every run, so
its effect and its token cost must be visible.

## Requirements → acceptance

| # | Requirement | Acceptance |
|---|---|---|
| R1 | Skill = name, type, short directive description, markdown body; DB is the source of truth | `GET/POST/PUT/DELETE /skills`; body change bumps `version` and snapshots `skill_versions` |
| R2 | Manage skills manually | `/skills` page: card list (name, type, source, description, enabled toggle, "N agents"), click → side panel with **Config** (editor) and **Preview** tabs; "Add Skill" → Create / Import |
| R3 | Description is the skill's interface | Editor hint under Description asks for a directive sentence ("Use when… / Flag…") |
| R4 | Attach several skills to an agent in order | Agent editor → **Skills** tab: every skill, checkbox = attached & enabled for this agent, drag (or ↑/↓) to reorder, Save; order = order of blocks in the prompt |
| R5 | Show and measure the effect | Run trace → Configuration "Skills loaded" (name · tokens); Prompt assembly has a separate **Skills** block with total tokens; live log line `Loaded N skill(s) (X tokens)`; a disabled skill appears nowhere |
| R6 | Safe import | Upload `.md` or `.zip` → server extracts only `SKILL.md`/the markdown core → preview (name, description, type, body, warnings, ignored files) → saved only after **Confirm**; scripts/binaries are listed as ignored and never executed or stored; imported skills are saved **disabled** and marked `Imported` until a human enables them |
| R7 | Specialized agents from skills, no forced personas | Seed adds two agents without hard-wired rules in code: **Test Quality Reviewer** and **API Contract Reviewer**, plus seed skills linked to them |
| R6b | Import from URL (2026-11-29) | One "Add skill" dialog with tabs **Create · From file · Import from URL**. `POST /skills/import/url {url}` fetches the file server-side through the SSRF-guarded `UrlFetcher` adapter (https only, default port, no credentials, every DNS answer checked and the socket pinned to it, internal/private/metadata ranges refused, ≤3 re-validated redirects, 2 MB cap, 10 s timeout; GitHub `blob` pages read from `raw.githubusercontent.com`) and returns the same untrusted preview; saved as source `imported_url`, **disabled** |
| R2b | Card usage stats (2026-11-29) | Card shows type, enabled toggle, delete (confirm), `Source · vN`, agents chip, `X% pull freq · Y% accept` — pull freq = completed runs whose trace lists the skill / completed runs; accept = accepted findings / findings of those runs |

Out of scope: searching skills on the internet, accept/dismiss memory,
parallel agent runs, storing the skill's file tree.

## Data model

- `skills` (exists since 0000): `source` gains the value `imported` (text
  column, no DB constraint → no migration).
- `agent_skills` (exists): **new column `enabled boolean not null default true`**
  (migration 0011) — lets an agent keep a skill's position but switch it off
  (needed for the control experiment).
- `skill_versions` (exists): one row per saved body version.

## Prompt assembly

Enabled links (`agent_skills.enabled && skills.enabled`) in `order` are
rendered by the server as

```
### Skill: <name>
<body>
```

and passed to `reviewer-core` as `skills: string[]`; `assemblePrompt` puts them
in the user message under `## Skills / rules` (before memory, repo map, diff).
Imported bodies are sanitised on import (HTML comments, zero-width chars and
frontmatter keys other than name/description/type dropped) because a vetted
skill is meant to be followed, so it is NOT wrapped in `<untrusted>`.

## Trace contract

`RunTrace.config.skills?: { id, name, version, tokens }[]` (nullish; old traces
have none). `PromptAssembly.skills` keeps the joined block text.

## Control experiment

| Agent | Demo PR | Without skills | With skills |
|---|---|---|---|
| Test Quality Reviewer | `demo/happy-path-tests` — function with a branch + test only for the happy path | misses or only generic remark | flags the untested branch and the boundary value |
| API Contract Reviewer | `demo/api-contract-change` — route param/response shape changed | misses | flags breaking change for existing clients |

Toggle the agent's skills in the Skills tab between the two runs; compare
findings and the Skills block tokens in the trace.
