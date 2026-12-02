# mcp/ — `@devdigest/mcp` (devdigest-mcp, stdio MCP server)

Module guide. Root map: [../AGENTS.md](../AGENTS.md).

A thin MCP wrapper over the DevDigest Fastify API so Claude Code (or any MCP
client) can run reviews from the terminal. Standalone package, **npm**, not
started by `scripts/dev.sh`.

## Before answering

Search `mcp/README.md` and `mcp/INSIGHTS.md` first; API shapes come from
`server/src/vendor/shared/contracts/` (`review-api.ts`, `trace.ts`, `knowledge.ts`).

## Conventions (not obvious from code)

- **No business logic here.** Every capability is an existing API route; if a
  tool needs new data, add a route in `server/` and call it from
  `src/api-client.ts`. Never import server code or touch the DB.
- **`api-client.ts` is the permission boundary**: one method per allowed call,
  no generic request. Adding a write call is a security decision — say so in
  the PR. `readOnlyHint` is only a hint for the client.
- **stdout is the protocol.** Never `console.log`; write diagnostics to stderr.
- **Errors are `ToolFailure(message, hint)`** → `isError` result with
  "Next step: …". Every not-found path names how to get a valid value.
- **Keep output compact**: return the `verdict.ts` shape, clip text, drop
  dismissed findings. Do not pass through raw API objects or run traces.
- Tool descriptions say *when* to call (≤ 2 sentences); the server
  `instructions` stay two sentences — with Tool Search they are what the model
  reads before loading schemas.
- Adding/removing a tool: update the test "exposes exactly the five DevDigest
  tools", `README.md` and the tools table.

## Use when

- Setup, Inspector, Claude Code config, tool contract → read [README.md](README.md)
- Findings → read [INSIGHTS.md](INSIGHTS.md)

## Commands (run inside `mcp/`)

```sh
npm install
npm run typecheck
npm test
npm run build        # dist/index.js — what .mcp.json launches
npm run inspector    # MCP Inspector UI against dist/index.js
```
