# Feature specs (SDD) — cross-module only

This top-level folder holds **only specs for features that touch several
modules** (for example server + client + reviewer-core). A feature that lives
in one module keeps its spec in that module: `<module>/specs/`.

One folder per feature, named by date and feature so specs stay distinguishable:

```
specs/<YYYY-MM-DD>-<feature>/
  spec.md          what & why — spec-creator (English, EARS AC-IDs, design analysis)
  plan.md          how & order — implementation-planner, every task cites AC-IDs
  review.md        architecture review + fix iterations — /run-plan
  verification.md  plan-verifier matrix AC → task → test → commit — /run-plan
```

Pipeline and agents: [.claude/agents/README.md](../.claude/agents/README.md).
spec-creator and implementation-planner are run manually; `/run-plan` executes
an approved plan.
