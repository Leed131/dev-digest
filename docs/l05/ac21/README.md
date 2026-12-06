# L05 — AC-21 demo: the reviewer cites an attached project-context document

Spec: [`specs/2026-12-05-project-context-folder/spec.md`](../../../specs/2026-12-05-project-context-folder/spec.md) (AC-21).

1. `docs/architecture-invariants.md` (INV-1: route files must not import the db layer) merged to `main` — PR #52.
2. Attached to the **General Reviewer** in its Context tab.
3. Reviewed demo PR #53 (DO NOT MERGE): `GET /repos/:id/stats` queries `app.container.db` in a route without workspace scoping.

Result (2026-12-06, deepseek/deepseek-v4-flash via OpenRouter, 30.9 s, $0.0003, 1 finding, grounding 1/1):

| Finding — CRITICAL at `server/src/modules/repos/routes.ts:37-47`, cites INV-1 | Trace — Specs read `docs/architecture-invariants.md · 343 tok` |
|---|---|
| ![finding](1-finding-inv1.png) | ![trace](2-trace-specs-read.png) |
