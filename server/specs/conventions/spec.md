# Spec — Conventions extractor → `repo-conventions` skill (L02 homework)

Status: implemented on `claude/project-thread-iw099c`. Source of truth: the
L02 homework text ("Conventions Extractor + API Contract Reviewer"). Design
reference: "Skills Lab — Conventions" and "Create skill from conventions".

## Problem

Team rules rarely get written down; they live in the code (file naming, error
handling, module layout). Copying them into a skill by hand means re-reading
the repo. The extractor drafts candidates, each backed by evidence from real
code, and the user decides which ones are worth a skill.

## User stories → acceptance

| # | As a user I can… | Acceptance |
|---|---|---|
| U1 | run a convention analysis of the repo | Sidebar **Conventions** → `/repos/:repoId/conventions`; empty state with **Run extraction**; `POST /repos/:id/conventions/extract` |
| U2 | see every convention with evidence from code | Card: rule, category tag, `path:line` + snippet, confidence bar; the path links to the file on GitHub (`blob/<default_branch>/<path>#L<a>-L<b>`) |
| U3 | accept or reject each one | **Accept** / **Reject** → `PATCH /conventions/:id { status }`; badges **Accepted** / **Rejected**; header "N of M accepted" |
| U4 | edit the text of a convention | Pencil on the card → inline textarea → `PATCH /conventions/:id { rule }` |
| U5 | open "Create skill" with the accepted ones | **Create skill** (disabled until ≥ 1 accepted) opens the modal; rejected and pending ones are not in the body |
| U6 | edit the future skill's name, description and body | Name `repo-conventions`, description "N house conventions extracted from `<repo>`", type `convention`, **Enabled off by default**, markdown body (one `##` section per category, rule + `Detected in \`path:line\``), token count |
| U7 | save or cancel | **Create skill** → `POST /skills` with `type: convention`, `source: extracted`, `evidence_files`; **Cancel** closes without saving |

## Acceptance criteria from the homework

P1 (blocking): analysis shows conventions in the UI · accept/reject each ·
a skill is created from accepted ones only · the skill can be linked to an
agent and a review run with it · PR with description and a demo video.

P2: evidence = real file + snippet, click → GitHub · candidates without
evidence are dropped **by code** · files are chosen by code via
`getConventionSamples()` and the model is called **once** per run · rule and
skill text editable before save · skill saved as `convention` / `extracted`
and visible in the run trace Skills block · server tested with the mock LLM ·
API Contract Reviewer with 3–4 skills and the with/without-skills experiment
in the PR.

P3: Re-scan does not duplicate accepted conventions · empty state and a clear
error · page texts from `client/messages/en/conventions.json` · one skill
imported. (Several skills from one set of conventions: not done.)

## Pipeline (one model call)

1. **Inputs by code, no model:** repo config files that exist
   (`CONFIG_FILES`: eslint, tsconfig, prettier, editorconfig, package.json) +
   top `SAMPLE_FILES` = 12 paths from `container.repoIntel.getConventionSamples`.
   Each file is read with `git.readFile`, truncated to `MAX_FILE_LINES`, and
   wrapped in `<untrusted path="…">`.
2. **One structured call** (`schemaName: ConventionExtraction`): returns up
   to `MAX_CANDIDATES` items `{ rule, category, evidence_path,
   evidence_snippet, confidence }`.
3. **Evidence check by code:** keep a candidate only if `evidence_path` is one
   of the files sent to the model and the snippet occurs in that file
   (whitespace-insensitive, line by line). The server stores the snippet as it
   is in the file and the 1-based line where it starts.
4. **Re-scan:** in one transaction, delete pending and rejected candidates of
   the repo, skip new rules whose text equals an accepted one (case- and
   space-insensitive), insert the rest.

Model: Settings → Feature models → Conventions when set; otherwise the
provider/model of the workspace's first enabled agent (a key the user already
has); otherwise the registry default.

## Data model

The `conventions` table exists (starter). A new generated migration adds
`category`, `status` (`pending` | `accepted` | `rejected`), `evidence_line`,
`created_at`. `accepted` stays and mirrors `status = accepted`. No new table.

## Errors

Repo not found → 404. Repo not cloned or not indexed (no samples) → 400 with
"index the repo first". Model failure → 502 with the provider message; the
page shows `extractionFailed` and keeps the previous candidates.

## Part 2 — API Contract Reviewer

Seed links `breaking-change`, `response-schema`, `semver-discipline`; each
body has a directive description and a good/bad example.
`deprecation-policy` ships as `docs/skills-examples/deprecation-policy.md` for
the import path. The experiment (a PR that moves a route or renames a response
field; review without and with skills) is run by the user on her PC.
