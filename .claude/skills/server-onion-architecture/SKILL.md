---
name: server-onion-architecture
description: ALWAYS invoke before adding or changing a route, service, repository, adapter or DI wiring under server/src. Enforces the DevDigest Onion layering — route → service → domain/repository via the container, external integrations (git, GitHub, LLM, code index, secrets) only in adapters at the edge, dependencies pointing inward. Do not call an adapter from a route without this skill.
---

# Server Onion architecture

Scope: `server/` (`@devdigest/api`, Fastify 5 + Drizzle) and its use of
`reviewer-core`. Framework mechanics live in `fastify-best-practices` and
`drizzle-orm-patterns`; this skill only fixes **which layer may know what**.

## 1. Layers (outside → inside)

```
 HTTP  ─▶  routes.ts        transport: parse/validate (Zod), auth context, map errors → status
           │ calls
           ▼
           service.ts       use case: orchestration, rules, DTO mapping (snake_case)
           │ calls                         │ asks the container for ports
           ▼                               ▼
           repository.ts    persistence    platform/container.ts (DI)
           (Drizzle, workspace-scoped)       │ builds
           ▼                                 ▼
           db/schema/*.ts                  adapters/*  (git, github, llm, codeindex,
                                                        secrets, tokenizer, embedder…)
 Domain core: reviewer-core (pure: diff → prompt → LLM port → findings)
```

Dependencies point INWARD. Inner code never imports outer code:

| Layer | May import | Must NOT import |
|---|---|---|
| `routes.ts` | its `service.ts`, `_shared/context.ts`, `_shared/schemas.ts`, `platform/errors.ts`, Zod contracts | `adapters/*`, `db/schema`, `repository.ts`, another module's internals |
| `service.ts` | its `repository.ts`, `helpers.ts`, `Container` (type), `@devdigest/shared`, `@devdigest/reviewer-core` | Fastify (`req`, `reply`), concrete adapter classes |
| `repository.ts` | `db/client`, `db/schema`, drizzle-orm | services, adapters, Fastify |
| `adapters/*` | SDKs (octokit, simple-git, openai…), `@devdigest/shared` port types | modules, services, Fastify |
| `reviewer-core/src` | `@devdigest/shared` types only | anything from `server/` or `client/`, any I/O |

## 2. Rules

1. **A route is a thin adapter.** Validate input with Zod, resolve
   `getContext(app.container, req)`, call ONE service method, return its DTO or
   throw `NotFoundError`/`ValidationError`. No SQL, no SDK, no business `if`s.
2. **Adapters are reached only through the container**, and only from services
   (or executors/pipelines inside a module). Never `new OctokitGitHubClient()`
   or `container.github()` inside `routes.ts`.
3. **Ports, not implementations.** Services type against port interfaces
   (`GitClient`, `LLMProvider`, `Tokenizer`, `SecretsProvider`) so tests can
   inject `src/adapters/mocks.ts` via `ContainerOverrides`.
4. **Persistence is workspace-scoped** in the repository (`where workspaceId`).
   A service never builds a Drizzle query itself.
5. **DTO mapping happens in the service/helpers** (`toSkillDto`): camelCase rows
   in, snake_case JSON out. Routes never leak DB rows.
6. **Secrets** are read via `container.secrets` inside adapters/container
   factories only; they never travel through route or service return values.
7. **Untrusted input stays data.** Anything from GitHub, a diff, an uploaded
   file or an imported skill is parsed/sanitised in a service helper before it
   is stored or sent to an LLM; executable content is never run.
8. **Cross-module access** goes through the container getters
   (`container.agentsRepo`, `container.reviewRepo`), not deep imports.

## 3. Known legacy (do not copy)

`modules/pulls/routes.ts` and `modules/polling/routes.ts` call
`container.github()` directly in route handlers. Treat it as debt: new code
moves such calls into the module's service.

## 4. Adding a module — recipe

1. `db/schema/<x>.ts` (+ `pnpm db:generate` for a NEW migration; never edit old ones).
2. `modules/<x>/repository.ts` — Drizzle, workspace-scoped.
3. `modules/<x>/service.ts` — use cases + DTO mapping; adapters via container.
4. `modules/<x>/routes.ts` — default-export Fastify plugin with Zod schemas.
5. Register it in `modules/index.ts`.
6. Tests: pure helpers in `test/<x>.test.ts`; DB paths in `test/<x>.it.test.ts`.

## 5. Review checklist (used by `pr-self-review`)

- [ ] No `adapters/*` import and no `container.<adapter>` call in any `routes.ts`.
- [ ] No Drizzle (`db.select`, `t.<table>`) outside `repository.ts` (and db/ seed/migrate).
- [ ] Services don't touch `req`/`reply`.
- [ ] New queries filter by `workspaceId`.
- [ ] DTOs are snake_case and mapped explicitly.
- [ ] Untrusted text is sanitised/wrapped before storage or prompting.
- [ ] Schema change = new generated migration; old migrations untouched.
