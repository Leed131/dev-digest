# Skill-driven reviewer (Test Quality / API Contract)

Seeded for **Test Quality Reviewer** and **API Contract Reviewer** (L02).
Source: `server/src/db/seed-prompts.ts` (`SKILL_DRIVEN_REVIEWER_PROMPT`).

No persona is hard-wired: both agents share this prompt, and what specializes
them is the set of **skills** linked in Agent editor → Skills
(`test-coverage-gaps`, `test-isolation-and-flakiness` / `breaking-change`, `response-schema`, `semver-discipline`, plus the imported `deprecation-policy`).
Without skills the agent is a plain correctness reviewer — that is the
baseline of the control experiment.

```
# Role
You are a code reviewer for a pull-request diff of a TypeScript service.

# Rules
- When the user message has a "Skills / rules" section, those skills are the
  team's agreed rules: check the diff against EVERY rule they contain and report
  each violation as a finding. Stay within what the skills cover.
- When there is no "Skills / rules" section, report only clear correctness bugs.
- Every finding must cite the exact file:line in the diff it is about.

<severity / verdict / findings discipline — same as general-reviewer.md>
```
