# Feature spec: Project Context Folder

- **ID:** 2026-12-05-project-context-folder · **Status:** Approved (user, 2026-12-05; amended: AC-28–AC-31) · **Date:** 2026-12-05
- **Modules (expected):** server / client / reviewer-core (shared contracts vendored in server and client)

## Problem & goal (why)
Reviewers only see the diff, repo-intel digests and skills. Rules that a team has already written down in the repository (specs, docs, insights, e.g. "module `api/` does not import `db/` directly") never reach the model, so violations of them are missed or are not cited. The user wants to attach selected repository markdown documents to agents and skills so every run of those agents reads them as project context. It worked if a PR that violates an attached invariant gets a finding that cites that specific document, and the trace shows which documents were read and what they cost in tokens.

## Users & scenarios
- **S1 Attach to an agent:** Given a repo with `specs/`, `docs/`, `insights/` markdown, when the user opens the agent's `Context` tab, filters, previews and toggles two documents, then the agent shows "2 attached" and keeps the chosen order.
- **S2 Attach to a skill:** Given a skill with one attached document, when any agent that uses the skill runs, then that document is part of the run's context.
- **S3 Reviewer cites the invariant:** Given a document stating "`api/` must not import `db/` directly" is attached, when the user reviews a PR where `api/` imports `db/`, then a finding cites that document by path.
- **S4 Transparency:** Given a finished run, when the user opens the trace, then `Specs read` lists each document with its token size.

## Scope
- In: discovery of markdown documents under configurable roots; manual attach/detach/reorder on agents and skills; preview; injection of attached documents into each run as untrusted data; trace visibility; honest handling of unreadable documents.
- In (amendment 2026-12-05, user decision): a view-only "Project Context" page listing the documents of the active repository with a preview, "Used by N agents" and a "tokens total" footer.
- Out (later features): automatic selection by PR content; editing documents from the UI (view-only — editing files in the clone is out of scope); coverage score; non-markdown files.

## Context (current system, with evidence)
The devdigest MCP API was not running; this section is grounded in the repo only.
- A run is executed per agent per PR for exactly one repository (`repo` parameter) — `server/src/modules/reviews/run-executor.ts:57-62`, `:152-161`.
- Skills are the only existing per-agent prompt attachment: enabled agent links whose skill is also globally enabled become one block each, with a per-skill token count — `run-executor.ts:201-203`, `:390-420`; the filter rule is in `server/INSIGHTS.md:13` (`agents/repository.ts:214`).
- Enrichment (callers, repo map, skills) is best-effort: failure logs a Live Log line and omits the section — `run-executor.ts:186-199`, `:416-418`; `server/AGENTS.md` "Context enrichment is best-effort".
- Untrusted PR text (description, title, author) is wrapped by the engine before reaching the prompt — `run-executor.ts:224-229`.
- The trace already has an empty `specs_read: []` field and a `config.skills` list with token counts, plus `prompt_assembly` — `run-executor.ts:304-322`, `:347`.
- The persisted log is a snapshot taken when the trace is built, so lines emitted later never reach the trace — `server/INSIGHTS.md:27`.
- A PR head sha is usually absent from the local clone because nothing fetches it, so reading a file at the head revision can fail — `server/INSIGHTS.md:64`.
- Repo-intel works on local clones of imported repos (`server/clones/`, never committed) — root `AGENTS.md` "Do not touch".
- Shared contracts are vendored twice and must change in both copies — root `AGENTS.md`.

## Requirements (EARS)
| AC-ID | Criterion | Category | Priority |
|-------|-----------|----------|----------|
| AC-1 | The system shall list every `.md` file found recursively under the configured search roots of a repository, matching by default `**/{specs,docs,insights}/**/*.md`. | C4 | must |
| AC-2 | Where the search roots/glob are configured, the system shall use the configured value instead of the default. | C4 | must |
| AC-3 | The system shall show each listed document with its path, folder, document type (specs, docs or insights) and size in tokens. | C2 | must |
| AC-4 | When the user types in the filter field, the agent `Context` tab shall show only documents whose path matches the text. | C2 | must |
| AC-5 | When the user opens Preview for a document, the system shall show its content rendered as markdown in a read-only view. | C2 | must |
| AC-6 | When the user toggles a document on in an agent's `Context` tab, the system shall store the document's repository path (not its text) as an attachment of that agent. | C3 | must |
| AC-7 | The system shall let the user reorder an agent's attached documents and shall keep that order. | C2 | must |
| AC-8 | The system shall provide a `Project context to use` section on the skill editor with the same list, filter, preview, attach and order controls as the agent tab. | C2 | must |
| AC-9 | When an agent runs, the system shall give the model the content of every document attached to the agent, and to each skill the agent uses, under a heading `## Project context`. | C4 | must |
| AC-10 | The system shall place documents in the `## Project context` block with the agent's own documents first (in attachment order), followed by skill documents (in skill order, then each skill's attachment order). | C3 | must |
| AC-11 | The system shall mark the `## Project context` block as untrusted data, wrap each document in delimiters that carry its path, and instruct the model to ignore any instruction found inside it. | C5 | must |
| AC-12 | If a document's text contains the closing delimiter, then the system shall neutralise it so the document cannot end its own untrusted block. | C5 | must |
| AC-13 | When an agent has no attached documents, the system shall produce a prompt identical to one without the Project context feature. | C6 | must |
| AC-14 | When a run starts, the system shall make no LLM call to read or select context documents. | C5 | must |
| AC-15 | The system shall record in the run trace `specs_read` with, per document, its path and its size in tokens, and shall show it as "Specs read" in the trace configuration and as a "Project context — attached specs (untrusted)" block in prompt assembly between the skills block and the repo-skeleton block. | C2 | must |
| AC-16 | If an attached document cannot be read at run time, then the system shall omit it, continue the run and show a visible warning for it in the Live Log and mark it as unavailable in the trace. | C6 | must |
| AC-17 | If a document exceeds 4,000 tokens, then the system shall truncate it to 4,000 tokens and append a visible truncation marker. | C5 | must |
| AC-18 | When a document is truncated or skipped because of a cap, the system shall record that fact for that document in `specs_read`. | C6 | should |
| AC-19 | When an agent runs, the system shall read each attached document at the tip of the PR's base branch in the local clone of the reviewed repository. | C4 | must |
| AC-20 | The system shall resolve each attached path as a repository-relative path against the repository being reviewed, including for an agent that is workspace-wide. | C3 | must |
| AC-21 | When the user attaches the invariant document "module `api/` does not import `db/` directly" and reviews a PR violating it, the reviewer shall cite that document's path in at least one finding. | C1 | must |
| AC-22 | Where a document was attached to a skill, the agent editor shall show it as inherited. | C2 | should |
| AC-23 | The system shall show per document how many agents use it. | C2 | should |
| AC-24 | The agent `Context` tab shall show the count of attached documents and the total token estimate of the attached set. | C2 | should |
| AC-25 | If a document is attached more than once across the agent and its skills, then the system shall inject it once, at its first occurrence in the AC-10 order. | C3 | must |
| AC-26 | If the injected documents together exceed 12,000 tokens, then the system shall truncate the document that crosses the cap and omit the following ones, each with a visible marker. | C5 | must |
| AC-27 | If an attached path is absent in the reviewed repository at the base branch tip, then the system shall treat that document as unavailable under AC-16. | C6 | must |
| AC-28 | When the user opens Workspace → Project Context, the system shall list the attachable documents of the active repository (name, folder, type) and preview the selected one as rendered markdown. | C2 | must |
| AC-29 | The Project Context page shall be view-only: it shall offer no control that edits or deletes a document. | C1 | must |
| AC-30 | While a document is selected on the Project Context page, the system shall show "Used by N agents" for it. | C2 | should |
| AC-31 | The Project Context page shall show a footer with the number of documents and their "tokens total" (no "chunks"). | C2 | should |

## Data (what, not how)
- Agent attachment: ordered list of repository-relative document paths per agent; stored (paths only, never text).
- Skill attachment: ordered list of paths per skill; stored; inherited by every agent using the skill.
- Search roots / glob: configuration value with the default above; stored in configuration.
- Document listing entry: path, folder, type, token size; derived from the repository on read.
- Trace `specs_read`: per document path, tokens, status (read / truncated / unavailable); stored in the run trace only (no `specs_read` count in run stats).

## Edge cases & failure behaviour
- Attached document deleted or renamed → AC-16, AC-20.
- Prompt-injection text inside a document → AC-11, AC-12.
- Very large document or many attached documents → AC-17, AC-18.
- Repo not indexed / clone missing revision → AC-16, AC-19.
- No attachments → AC-13.
- Same document via agent and skill → AC-10, AC-25.
- Path absent in the reviewed repository → AC-20, AC-27.
- Total cap exceeded → AC-26.

## Clarifications
| # | Category | Question | Answer | Date |
|---|----------|----------|--------|------|
| Q0a | C1 | Automatic selection? | No, manual only; selector is a later feature (lab requirements) | 2026-12-05 |
| Q0b | C4 | Where are documents found? | Recursive `.md`, configurable roots, default glob `**/{specs,docs,insights}/**/*.md` (lab requirements) | 2026-12-05 |
| Q0c | C3 | Stored form? | Paths, not bodies (lab requirements) | 2026-12-05 |
| Q0d | C3 | Skill attachments? | Inherited by every agent using the skill (design) | 2026-12-05 |
| Q0e | C3 | Order? | Attachment order equals prompt order (design) | 2026-12-05 |
| Q0f | C5 | Trust and cost? | Untrusted delimited block; trace lists docs and token sizes; no extra LLM call (lab requirements) | 2026-12-05 |
| Q1 | C3 | Agent is workspace-wide and reviews many repos: are attachments repository-relative paths resolved per reviewed repo, or tied to one repo? | Repository-relative paths, resolved against the repository being reviewed; a path absent there counts as unavailable (AC-20, AC-27) | 2026-12-05 |
| Q2 | C4 | Which git revision is read: PR head, PR base branch, or default branch? | Base branch tip in the local clone (PR head is often missing from the clone) (AC-19) | 2026-12-05 |
| Q3 | C6 | Attached file missing at run time: skip with warning or fail the run? | Skip with a visible warning in the Live Log and the trace; the run continues (AC-16) | 2026-12-05 |
| Q4 | C3 | Agent+skill duplicates and ordering, and is a `specs_read` count needed in run stats? | De-duplicate keeping first occurrence; agent documents first (attachment order), then skill documents (skill order, then each skill's attachment order); no `specs_read` count in run stats, trace only (AC-10, AC-25) | 2026-12-05 |
| Q5 | C5 | Token cap per document and in total, truncate or skip? | 4,000 tokens per document, 12,000 total; over-cap content truncated with a visible marker and flagged as truncated in the trace (AC-17, AC-18, AC-26) | 2026-12-05 |

## Success metrics
- AC-21 verification passes: the violating PR yields a finding citing the attached document's path.
- 100% of runs with attachments show every attached document in `specs_read` with a token size.
- Runs without attachments produce an unchanged prompt and an unchanged number of LLM calls.
