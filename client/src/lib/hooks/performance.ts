/* hooks/performance.ts — saved-run metrics: agent Stats tab + Agent Performance.
   GET only; nothing here can start a review. */
"use client";

import { useQuery } from "@tanstack/react-query";
import type { AgentPerf, AgentStats } from "@devdigest/shared";
import { api } from "../api";
import { periodQuery, type Period } from "../period";

/** Decisions and runs change on other screens, so every visit re-reads. */
const ALWAYS_FRESH = { staleTime: 0 } as const;

export function useAgentPerformance(period: Period) {
  const query = periodQuery(period);
  return useQuery({
    queryKey: ["performance", "all", query],
    queryFn: () => api.get<AgentPerf>(`/agents/performance?${query}`),
    ...ALWAYS_FRESH,
  });
}

export function useAgentStats(agentId: string, period: Period) {
  const query = periodQuery(period);
  return useQuery({
    queryKey: ["performance", "agent", agentId, query],
    queryFn: () => api.get<AgentStats>(`/agents/${agentId}/stats?${query}`),
    ...ALWAYS_FRESH,
  });
}
