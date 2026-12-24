# Spec: Pages & Data Flow

Each page, its data sources, and TanStack Query keys.

## `/` — Dashboard

**Component:** `app/page.tsx` (RSC)
**Data:** Repo list via `GET /repos`
**Query key:** `["repos"]`
**Behavior:** If no repos exist, redirects to `/onboarding`.

## `/onboarding` — First-Run Setup

**Component:** `app/onboarding/page.tsx` (client)
**Data:** `GET /settings` to check if API keys are configured
**Query key:** `["settings"]`
**Behavior:** Multi-step wizard. On completion, navigates to `/`.

## `/repos/:id/pulls` — PR List

**Component:** `app/repos/[id]/pulls/page.tsx` (RSC shell + client list)
**Data:**
- `GET /repos/:id` — repo details
- `GET /repos/:id/pulls` — PR list
**Query keys:** `["repo", id]`, `["pulls", repoId]`
**Actions:** "Import PRs" button → `POST /repos/:id/pulls/import`

## `/pulls/:id` — PR Detail

**Component:** `app/pulls/[id]/page.tsx` (RSC shell + client detail)
**Data:**
- `GET /pulls/:id` — PR with diff
- `GET /pulls/:id/reviews` — list of reviews with findings
**Query keys:** `["pull", id]`, `["reviews", pullId]`
**Actions:**
- "Run Review" → `POST /pulls/:id/review` → receives `runId` → subscribes to `useRunEvents(runId)`
- Reviews list updates via `invalidateQueries(["reviews", pullId])` on `completed` SSE event

## `/agents` — Agent Management

**Component:** `app/agents/page.tsx` (client)
**Data:** `GET /agents`
**Query key:** `["agents"]`
**Actions:** Create / edit / delete agents. All mutations invalidate `["agents"]`.

### `/agents/:id?tab=stats` — Agent Stats

**Data:** `GET /agents/:id/stats` for the period in `?period=` (`1d`, `30d`, or `custom` with `from`/`to` dates)
**Query key:** `["performance", "agent", id, periodQuery]`

## `/agent-performance` — Agent Performance

**Component:** `app/agent-performance/_components/AgentPerformanceView` (client)
**Data:** `GET /agents/performance`, same `?period=` as the Stats tab
**Query key:** `["performance", "all", periodQuery]`
**Behavior:** Read-only. Sorting and row expansion use the loaded rows, no request. "View" opens the agent's
Stats tab for the same period, where every number must match its row. Loading, error and empty states show no numbers.

## `/settings` — Settings

**Component:** `app/settings/page.tsx` (client)
**Data:** `GET /settings`
**Query key:** `["settings"]`
**Actions:** `PUT /settings` — updates API keys and LLM provider. Keys are never returned in full (masked). Mutation invalidates `["settings"]`.
