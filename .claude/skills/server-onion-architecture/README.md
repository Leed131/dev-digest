# server-onion-architecture (v1.1.0): research notes and sources

Read this only when you change the rules in SKILL.md. The skill applies these
sources to the DevDigest server, which uses Fastify 5, Drizzle,
Postgres/pgvector, Zod and the `reviewer-core` engine.

## Onion, hexagonal and clean architecture (the concept)

- [Jeffrey Palermo, The Onion Architecture, part 1](https://jeffreypalermo.com/2008/07/the-onion-architecture-part-1/).
  This is the original. The domain model is in the centre, all coupling points
  toward the centre, and infrastructure sits at the edge behind interfaces.
- [Mark Seemann, Layers, Onions, Ports, Adapters: it's all the same](https://blog.ploeh.dk/2013/12/03/layers-onions-ports-adapters-its-all-the-same/).
  Onion and ports-and-adapters are the same dependency rule. Our "ports" are
  the `@devdigest/shared` interfaces.
- [Robert C. Martin, The Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html).
  The dependency rule: source code dependencies point only inward.
- [Herberto Graça, Onion Architecture (Software Architecture Chronicles)](https://medium.com/the-software-architecture-chronicles/onion-architecture-79529d127f85).
  Application services orchestrate, and the composition root wires everything.
- [Hexagonal architecture (Wikipedia)](https://en.wikipedia.org/wiki/Hexagonal_architecture_(software)).
  Ports are owned by the core, and adapters are swappable, for example fakes in
  tests.
- [Remo Jansen, Implementing the Onion Architecture in Node.js with TypeScript](https://dev.to/remojansen/implementing-the-onion-architecture-in-nodejs-with-typescript-and-inversifyjs-10ad).
  The TypeScript version with a DI container. We use a hand-written container
  instead of InversifyJS.
- [Domain-Driven Hexagon (sairyss)](https://github.com/Sairyss/domain-driven-hexagon).
  A large TypeScript reference for modules, repositories and the mapping of
  domain errors to HTTP.

## Our tools

- [Fastify: Plugins](https://fastify.dev/docs/latest/Reference/Plugins/) and
  [Encapsulation](https://fastify.dev/docs/latest/Reference/Encapsulation/).
  Each module is a plugin, and encapsulation keeps its hooks and decorators
  local.
- [Fastify: Type Providers](https://fastify.dev/docs/latest/Reference/Type-Providers/).
  Zod schemas validate at the transport boundary.
- [Fastify: Errors](https://fastify.dev/docs/latest/Reference/Errors/).
  One error handler maps domain errors to status codes.
- [Drizzle: Transactions](https://orm.drizzle.team/docs/transactions).
  A multi-table write is one repository method inside `db.transaction`.
- [Building a modular monolith with Fastify (Matteo Collina, GitNation)](https://gitnation.com/contents/building-a-modular-monolith-with-fastify).
  Feature modules as plugins with explicit boundaries.

## How each idea maps to DevDigest

| Idea | Where |
|---|---|
| Domain core | `reviewer-core/src` (pure engine) |
| Application services | `server/src/modules/<x>/service.ts`, `reviews/run-executor.ts` |
| Ports | interfaces in `@devdigest/shared` (`LLMProvider`, `GitHubClient`, `GitClient`) |
| Adapters | `server/src/adapters/*` (`llm`, `github`, `git`), and fakes in `adapters/mocks.ts` |
| Persistence adapter | `modules/<x>/repository.ts` (Drizzle, workspace-scoped) |
| Composition root | `server/src/platform/container.ts` + `ContainerOverrides` |
| Transport | `modules/<x>/routes.ts` (Fastify plugin + Zod) |

## Changelog

- **1.2.0** (2026-11-28): "Known legacy" updated after the Phase 2 layering
  refactor (pulls, polling, settings, workspace moved to services).
- **1.1.0** (2026-11-28): "How our tools fit the onion" section and this
  README with sources.
- **1.0.0** (2026-11-28): first version with layers, rules, legacy, the
  module recipe and the checklist.
