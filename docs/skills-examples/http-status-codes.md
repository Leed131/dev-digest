---
name: http-status-codes
description: Use on every PR that changes a route handler; flag status codes that differ from the team's table.
type: convention
---
# HTTP status codes

| Situation | Code |
|---|---|
| read OK | 200 |
| created | 201 with the created resource |
| deleted / no body | 200 `{ ok: true }` (this API never uses 204) |
| validation error | 422 (Zod) |
| not found in this workspace | 404 — never 403, so ids are not probed |

Changing the code of an existing endpoint is a breaking change (CRITICAL).
