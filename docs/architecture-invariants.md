# Architecture invariants (server)

These rules are enforced in code review. A reviewer that finds a violation
should cite this document and the rule ID.

## INV-1 — The API layer does not import the database layer directly

**Module `api/` does not import `db/` directly.**

In this repository the API layer is every Fastify route file
`server/src/modules/*/routes.ts`; the database layer is `server/src/db/**`
(Drizzle schema, client, `drizzle-orm` query builders) and `container.db`.

- A route file MUST NOT import from `../../db/...`, `drizzle-orm`, or call
  `app.container.db` / `db.select()` / `db.insert()` / `db.update()` /
  `db.delete()` / `db.execute()`.
- A route parses the request, gets the workspace context, calls a **service**,
  and maps the result to a status code. Nothing else.
- Data access lives in the module's `repository.ts`, which the service uses
  (route → service → repository → db).

Why: routes stay thin and testable, workspace scoping is applied in one place
(the repository), and SQL never leaks into the transport layer.

Severity when violated: **CRITICAL** if the query skips workspace scoping
(cross-tenant data exposure), otherwise **WARNING**.

## INV-2 — External integrations only through adapters

Git, GitHub, LLM, code index and secrets are reached only through adapters
on the container (`container.git`, `container.github`, `container.llm`, …),
never imported directly from a route or service.
