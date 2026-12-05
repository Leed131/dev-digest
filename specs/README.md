# Feature specs (SDD)

Cross-module feature specifications. One folder per feature:

```
specs/<NNN-slug>/
  spec.md          what & why — written by the spec-creator agent (EARS AC-IDs)
  plan.md          how & order — implementation-planner, every task cites AC-IDs
  review.md        architecture (+ security) review summary — /run-plan
  verification.md  plan-verifier matrix AC → task → test → commit — /run-plan
```

Single-module specs live in `<module>/specs/` with the same layout. Pipeline:
[.claude/agents/README.md](../.claude/agents/README.md).
