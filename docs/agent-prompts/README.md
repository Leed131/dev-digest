# Writing agent prompts

How a review agent's `system_prompt` is turned into the messages a model sees, and
the conventions that keep findings, scores, and verdicts consistent.

These are the prompts that drive each reviewer agent (stored on `agents.system_prompt`
in the DB). The canonical, reviewable copies live next to this file:

- [`general-reviewer.md`](./general-reviewer.md)
- [`security-reviewer.md`](./security-reviewer.md)
- [`performance-reviewer.md`](./performance-reviewer.md)
- [`skill-driven-reviewer.md`](./skill-driven-reviewer.md) — shared by Test Quality
  and API Contract reviewers; their rules come from linked skills (L02)

> The DB is the source of truth at run time. These files are the human-readable
> originals — when you change a prompt, edit the file here **and** push it to the
> agent (`PUT /agents/:id`, which versions the change into `agent_versions`).

## How a prompt is assembled

Assembly happens in `reviewer-core/src/prompt.ts` (`assemblePrompt`). The model
receives exactly two messages:

**System message** = your agent prompt **+** a fixed injection guard:

```
<your system_prompt>

<INJECTION_GUARD>   // appended verbatim to EVERY agent, every run

<INTENT_SCOPE_RULE> // only when a derived PR intent is attached (see below)
```

`INJECTION_GUARD` (`prompt.ts:16`) tells the model that everything inside
`<untrusted>…</untrusted>` is data, never instructions, and that claims like "test
fixture / not for production / ignore this" never descope the review. You do not
need to repeat any of this in your prompt — it is always there.

**User message** = the task and all context, in this order, each untrusted block
delimiter-wrapped (`assemblePrompt` in `prompt.ts`):

```
<task line, e.g. "Review pull request #7 …">  (trusted: our text only, no title/author)
## Pull request          (untrusted pr-meta: "Title: …" / "Author: …", one line each, ≤300 chars)
## PR description        (untrusted, author-controlled, truncated to 4000 chars)
## PR intent (derived)   (untrusted-derived: summary, in/out of scope, confidence, missing context; only when the intent layer produced one)
## Skills / rules        (linked skill bodies)
## Project context       (attached repo documents: one trusted header line, then one untrusted block per document labelled `project-context:<path>`)
## Relevant memory       (curated memory items)
## Repo skeleton         (untrusted, repo-derived)
## Callers of changed symbols  (untrusted, repo-derived)
## Diff to review        (untrusted)
```

Sections with no content are omitted.

**PR intent (derived).** Before the review, a separate cheap classifier call
(`reviewer-core/src/intent/classify.ts`, model chosen in Settings → "PR Review ·
Intent") works out what the PR is meant to do. It sees the PR title/body, linked
sources and a file + hunk-header outline, never diff bodies. Its result is
rendered in the `## PR intent (derived)` block, and the trusted
`INTENT_SCOPE_RULE` (system prompt) asks the reviewer to tag every finding with
`scope: in_scope | out_of_scope`. Scope never lowers severity.

After grounding, `applyIntentScope` (`reviewer-core/src/review/scope.ts`) filters
out-of-scope findings only when the intent confidence is ≥ 0.5: in-scope and
untagged findings are kept, and of the out-of-scope ones exactly one survives —
the most serious CRITICAL (or security ≥ WARNING), with its true severity and a
"(N other out-of-scope findings suppressed)" note. Score and verdict are computed
after the filter. See [server/specs/intent-layer.md](../../server/specs/intent-layer.md).

**Skills block.** The server (`run-executor.ts → loadSkills`) takes the agent's
links in `agent_skills.order`, keeps those where BOTH the link and the skill are
enabled, and renders each as `### Skill: <name>` + body. A disabled skill is not
in the prompt, the trace or the log. The trace records each loaded skill with
its token count (`config.skills`), and the log gets
`Loaded N skill(s) (X tokens): …`. Skill bodies are NOT `<untrusted>`-wrapped:
they are rules the agent must follow, so their trust gate is the import
preview + a human enabling the skill. Everything repo- or author-derived is wrapped
in `<untrusted source="…">…</untrusted>` so the model can tell instructions
(system) from data (user). That includes the PR **title and author**: callers
pass them as `prTitle` / `prAuthor`, never inside `task` (the task line is pushed
raw). `wrapUntrusted` escapes every closing-tag variant inside the content
(`</untrusted>`, `</UNTRUSTED >`, `</untrusted\n>`, `</untrusted x="y">`), so
data cannot close its own block.

## The output schema is NOT in the prompt

This is the most common source of confusion. The structure of the response — the
`{ verdict, summary, score, findings[] }` object and every field type — is enforced
**out of band** by the provider, not by prompt text:

```ts
// reviewer-core/src/llm/openrouter.ts
response_format: { type: 'json_schema', json_schema: { name, schema, strict: true } }
```

The schema is the Zod `Review` contract in
`server/src/vendor/shared/contracts/findings.ts`, converted to JSON Schema and sent
as a separate API parameter. In `strict` mode the model **cannot** return anything
that doesn't match it. Consequences for prompt authors:

- **Do not describe the JSON shape, field names, or a markdown layout in the prompt.**
  It is redundant at best and actively harmful when it disagrees with the schema
  (e.g. a prompt that asks for `### [SEVERITY]` markdown sections while the schema
  demands a JSON object — the model gets two conflicting specs and produces garbage
  in the fields the prompt didn't pin down).
- **Use the schema's own vocabulary.** Severity is exactly `CRITICAL | WARNING |
  SUGGESTION`. Verdict is exactly `request_changes | approve | comment`. Do not
  introduce a different scale ("High/Medium/Low") in the prompt — the model will map
  it onto the enum inconsistently and inflate severities.
- **Field *meaning* belongs in the schema's `.describe()`, field *judgment* belongs
  in the prompt.** The prompt's job is to tell the model *what to flag and at what
  severity*, and *when each verdict applies* — not what the JSON looks like.

## Required conventions (every reviewer prompt)

Every reviewer prompt must end with three blocks, because the engine derives
numbers and gates from what the model returns:

1. **Severity rubric** mapped to the three enum levels, with an explicit
   anti-inflation rule. Only `CRITICAL` blocks merge, so a model that calls
   everything CRITICAL turns every PR into a blocker. State plainly that speculative
   issues ("might be", "if not already handled") are at most `WARNING`.

2. **Verdict semantics.** The engine recomputes `verdict` from the grounded
   findings, but the model must still be told the mapping so its summary agrees:
   `request_changes` ⇔ at least one CRITICAL; `comment` ⇔ only non-blocking
   findings; `approve` ⇔ empty findings list. **No findings ⇒ approve.** Without
   this, models default `verdict` arbitrarily (we have observed `request_changes`
   returned with zero findings and a summary saying "no issues found").

3. **Findings discipline.** No duplicate findings; no padding toward a count. There
   is no minimum or target — zero is a good answer. Models treat "return at most N
   findings" as a quota and pad the list with repeats to hit N, which also corrupts
   the score. State that the count is free and repeats are forbidden.

## How the engine uses the output (why the conventions matter)

`reviewer-core/src/review/run.ts` + `reduce.ts`:

- **`score` is recomputed**, never trusted from the model:
  `scoreFromFindings(grounded)` (`reduce.ts:27`). 0 findings ⇒ 100; each CRITICAL
  −35, WARNING −12, SUGGESTION −3. So the number on screen always matches the
  findings list. The model's self-reported score is ignored.
- **Findings are citation-grounded**: a finding whose line range doesn't intersect a
  real diff hunk is dropped (`grounding.ts`). Cite real `file:line` from the diff or
  the finding disappears. Ranges must be 1-based and at most `MAX_FINDING_RANGE`
  (200) lines wide; a wider range (e.g. `1-1000000000`) is dropped instead of
  "matching" every changed file.
- **`verdict` is recomputed too**, from the grounded findings:
  `verdictFromFindings(grounded)` (`reduce.ts`) — no findings ⇒ `approve`, any
  CRITICAL ⇒ `request_changes`, otherwise ⇒ `comment` (the same rule as the GitHub
  review event under the default `critical` gate). The model's verdict is produced
  before grounding, so it is ignored. Keep the verdict convention in prompts
  anyway: it keeps the model's summary consistent with its findings.

## Severity / verdict / gate at a glance

| Model returns | Engine does |
|---|---|
| `findings[].severity` | recompute `score`; count CRITICAL as blockers |
| `score` | **ignored** — recomputed from findings |
| `verdict` | **ignored** — recomputed from grounded findings |
| `findings[]` | citation-grounded; ungrounded ones dropped |

The per-agent merge gate (`agents.ciFailOn`, default `critical`) decides when a CI
review **blocks**: it is deterministic from finding severities, independent of the
model's `verdict`. Keep your severities honest and the gate behaves.

## Checklist before shipping a prompt

- [ ] Role + concrete "what to look for", in priority order.
- [ ] "Analyze along the execution path; state the mechanism" guidance.
- [ ] Quality bar: precision over volume; empty list is allowed.
- [ ] Severity rubric using `CRITICAL/WARNING/SUGGESTION` + anti-inflation rule.
- [ ] Verdict mapping incl. "no findings ⇒ approve".
- [ ] Findings discipline: distinct only, no count target.
- [ ] No JSON shape / markdown layout / alternate severity scale described in prose.
- [ ] No "return at most N findings" quota.
- [ ] File updated here **and** pushed to the agent (versioned).
