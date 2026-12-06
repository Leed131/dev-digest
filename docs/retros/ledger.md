# Workflow retro ledger

One row per SDD pipeline run, appended by `/workflow-retro`
(`.claude/skills/workflow-retro/SKILL.md`). Never rewrite old rows: the point
is the trend between runs.

| Date | Feature | Mode | Agents | Tokens | Cache read % | Tool calls | Wall | Peak conc. | Top action |
|------|---------|------|--------|--------|--------------|------------|------|------------|------------|
| 2026-12-05 | 2026-12-05-project-context-folder | quick (harness usage; cloud, no transcripts) | 9 calls (1 opus) | 855k | n/a | 195 | ≈ 30 min | 2 | preload AGENTS/INSIGHTS digest into implementer briefs; planner "verify, don't rediscover" — [retro](2026-12-05-project-context-folder.md) |
| 2026-12-05 | 2026-12-05-onboarding-generator | quick (harness usage; cloud) | 10 calls (1 opus) | 762k (−11%) | n/a | 136 | ≈ 17 min wall | 2 | docker health check before tests in /run-plan; keep cross-model plan review — [retro](2026-12-05-onboarding-generator.md) |
