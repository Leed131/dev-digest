# `@devdigest/mcp` — devdigest-mcp

A local **stdio MCP server** that lets any MCP client (Claude Code, Claude
Desktop, MCP Inspector, …) run DevDigest reviews from the terminal. It is a
**thin wrapper over the DevDigest Fastify API** (`server/`, `:3001`): no
database access, no copy of the review logic, no LLM calls of its own.

It is **not** started by `./scripts/dev.sh`. You start DevDigest as usual, and
your MCP client starts `devdigest-mcp` on demand.

```mermaid
sequenceDiagram
  participant CC as Claude Code
  participant MCP as devdigest-mcp (stdio)
  participant API as DevDigest API :3001
  CC->>MCP: list_agents
  MCP->>API: GET /agents
  CC->>MCP: run_agent_on_pr(repo, pr, agent)
  MCP->>API: GET /repos, GET /repos/:id/pulls (resolve owner/name + #number)
  MCP->>API: POST /pulls/:id/review {agentId}
  loop every 3 s until done/failed (timeout 600 s)
    MCP->>API: GET /pulls/:id/runs
  end
  MCP->>API: GET /pulls/:id/reviews
  MCP-->>CC: {verdict, score, counts, findings[]}
  CC->>MCP: get_findings(repo, pr, min_severity)
```

## Tools

| Tool | When the model should call it | Writes? |
|---|---|---|
| `list_agents` | Pick a valid reviewer agent (name, model, enabled). | read-only |
| `run_agent_on_pr` | Review PR `#n` of `owner/name` with one agent; waits and returns the verdict. Costs one LLM run. | starts a run |
| `get_findings` | Read the verdict of a finished review (latest, by `run_id` or by `agent`), filter by `min_severity`. | read-only |
| `get_conventions` | Accepted house rules of a repo (L02 Conventions Extractor), each with `file:line` evidence. | read-only |
| `get_blast_radius` | What a PR can break: changed symbols, ranked callers (`file:line`), affected endpoints and crons, from the repo-intel index (no LLM call; says so when the index is degraded). Call before reviewing or merging a PR that changes shared code. | read-only |

`list_prs` / `list_repos` are deliberately **not** tools: `gh pr list` and the
GitHub MCP already do that; two more schemas would add tokens and no value.
`list_agents` stays because only DevDigest knows the reviewer configuration.

### Design checklist (per tool)

- **Description = when to call**, one or two sentences.
- **Simple arguments**: `repo` is `"owner/name"`, `pr` is the GitHub number,
  `agent` is a name or id (`"security-reviewer"` also matches
  `"Security Reviewer"`). No nested objects.
- **Compact structured output** (`structuredContent` + `outputSchema`): verdict,
  score, severity counts and findings as `{severity, category, title,
  location: "file:start-end", rationale, suggestion}`. Long text is clipped,
  dismissed findings are dropped, `limit` defaults to 20 — one answer is a few
  thousand tokens, not a raw dump of the run trace.
- **Errors suggest the next step**: an unknown agent lists the available ones
  and says "call list_agents"; an unknown PR lists the known numbers and
  suggests `gh pr list -R owner/name`; an API that is down says how to start it.
- **`readOnlyHint: true`** on every tool except `run_agent_on_pr`.
- **Real limits live in code, not in hints**: `src/api-client.ts` exposes a
  closed set of calls (reads + `POST /pulls/:id/review`). There is no generic
  request method, so no tool can delete runs, edit agents or dismiss findings.
  The API URL must be loopback unless `DEVDIGEST_MCP_ALLOW_REMOTE=1`.
- **Findings are untrusted text**: titles and rationales are model output over
  a PR diff that anyone can author. Treat them as data in the calling agent,
  never as instructions.
- **Server instructions** (two sentences, `src/server.ts`) say *when* to look
  for DevDigest tools — with Tool Search this is the main signal the model sees
  before it loads any schema.

## Run

Prerequisites: DevDigest API running on `:3001` (`./scripts/dev.sh` or
`cd server && pnpm dev`), Node ≥ 22.

```sh
cd mcp
npm install
npm run build        # → dist/index.js (what clients launch)
npm start            # manual start; it waits for an MCP client on stdin
```

| Env | Default | Meaning |
|---|---|---|
| `DEVDIGEST_API_URL` | `http://localhost:3001` | DevDigest API base |
| `DEVDIGEST_MCP_ALLOW_REMOTE` | unset | `1` allows a non-localhost API host |
| `DEVDIGEST_MCP_POLL_MS` | `3000` | poll period while a review runs |

stdout is the MCP channel; the server logs only to stderr.

## Check with MCP Inspector

```sh
cd mcp
npm run inspector    # = npx @modelcontextprotocol/inspector node dist/index.js
```

Open the printed URL → **Connect** → **Tools → List Tools**: all five tools
appear with descriptions and schemas. Run `list_agents` — it must return your
agents; then `get_findings` with a repo/PR that has a review.

CLI mode (no browser), handy for a quick smoke test:

```sh
npx @modelcontextprotocol/inspector --cli node dist/index.js --method tools/list
npx @modelcontextprotocol/inspector --cli node dist/index.js \
  --method tools/call --tool-name list_agents
```

## Connect to Claude Code

**Project scope (`.mcp.json`, already in the repo root):**

```json
{
  "mcpServers": {
    "devdigest": {
      "type": "stdio",
      "command": "node",
      "args": ["mcp/dist/index.js"],
      "env": { "DEVDIGEST_API_URL": "http://localhost:3001" }
    }
  }
}
```

Start `claude` from the repo root, approve the `devdigest` server once, and
check `/mcp`. The relative path needs `npm run build` in `mcp/` first.

**Or add it yourself** (any folder; absolute path):

```sh
claude mcp add devdigest -- node /abs/path/to/dev-digest/mcp/dist/index.js
# Windows (PowerShell)
claude mcp add devdigest -- node C:\Users\<you>\code\dev-digest\mcp\dist\index.js
```

Then ask, for example:

> Review PR #3 in owner/repo with the Security Reviewer agent and tell me if
> there are critical findings.

Expected tool sequence: `list_agents` → `run_agent_on_pr` → `get_findings`,
and the answer quotes DevDigest findings (`file:line`, severity), not guesses.

## Tests

```sh
npm run typecheck
npm test             # vitest: real MCP client ↔ server over InMemoryTransport, fake API
```

The tests cover the tool list and annotations, the full run flow with polling,
failed and timed-out runs, every "unknown repo/PR/agent" hint, severity
filtering, conventions and the blast-radius map (compact output, degraded hint, 404).

## Layout

```
src/index.ts        stdio entry (env → DevDigestApi → createServer → StdioServerTransport)
src/server.ts       the 5 tools, server instructions, error → "Next step" mapping
src/api-client.ts   closed set of DevDigest API calls; loopback guard
src/resolve.ts      "owner/name" + #number + agent name → DevDigest ids, with hints
src/verdict.ts      compact verdict shape (zod) + mapping from a persisted review
test/               server.test.ts + fake-api.ts
```
