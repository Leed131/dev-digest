/* hooks/multiAgent.ts — React Query hooks for Multi-Agent Review:
   one grouped run, a PR's / repo's recent multi-agent runs, and per-agent estimates.
   (A multi-agent run is started via useRunReview({ prId, agentIds }).) */
"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import type {
  MultiAgentRun,
  MultiAgentRunSummary,
  RepoMultiAgentRunSummary,
  RunEstimatesResponse,
} from "@devdigest/shared";

/** Polling interval while any column is still running (SSE fallback). */
export const MULTI_AGENT_POLL_MS = 5000;

/** Per-agent duration/cost estimates from each agent's recent successful runs. */
export function useRunEstimates() {
  return useQuery({
    queryKey: ["run-estimates"],
    queryFn: () => api.get<RunEstimatesResponse>("/run-estimates"),
    staleTime: 60 * 1000,
  });
}

/** One multi-agent run. `poll` re-fetches every 5 s (while columns are running). */
export function useMultiAgentRun(id: string | null | undefined, opts: { poll?: boolean } = {}) {
  return useQuery({
    queryKey: ["multi-agent-run", id],
    queryFn: () => api.get<MultiAgentRun>(`/multi-agent-runs/${id}`),
    enabled: !!id,
    refetchInterval: opts.poll ? MULTI_AGENT_POLL_MS : false,
  });
}

/** Up to 10 most recent multi-agent runs for a PR (newest first). */
export function usePrMultiAgentRuns(prId: string | null | undefined) {
  return useQuery({
    queryKey: ["pr-multi-agent-runs", prId],
    queryFn: () => api.get<MultiAgentRunSummary[]>(`/pulls/${prId}/multi-agent-runs`),
    enabled: !!prId,
  });
}

/** Most recent multi-agent runs across a repo's PRs (newest first, server caps at 10). */
export function useRepoMultiAgentRuns(
  repoId: string | null | undefined,
  opts: { limit?: number; enabled?: boolean } = {},
) {
  const limit = opts.limit ?? 10;
  return useQuery({
    queryKey: ["repo-multi-agent-runs", repoId, limit],
    queryFn: () => api.get<RepoMultiAgentRunSummary[]>(`/repos/${repoId}/multi-agent-runs?limit=${limit}`),
    enabled: !!repoId && (opts.enabled ?? true),
  });
}
