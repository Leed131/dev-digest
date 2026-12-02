/* hooks/blast.ts — React Query hook for a PR's blast radius (changed symbols →
   ranked callers → endpoints/crons), served from the repo-intel index. */
"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import type { BlastRadius, PrHistory } from "@devdigest/shared";

/** GET /pulls/:id/blast. No LLM call; `degraded` says when the index was not used. */
export function useBlastRadius(prId: string | null | undefined) {
  return useQuery({
    queryKey: ["pr-blast", prId],
    queryFn: () => api.get<BlastRadius>(`/pulls/${prId}/blast`),
    enabled: !!prId,
  });
}

/** GET /pulls/:id/history — prior merged PRs touching this PR's files (GitHub, no LLM).
    The server answers an empty list when GitHub is unavailable, so this never errors the card. */
export function usePrHistory(prId: string | null | undefined) {
  return useQuery({
    queryKey: ["pr-history", prId],
    queryFn: () => api.get<PrHistory>(`/pulls/${prId}/history`),
    enabled: !!prId,
    staleTime: 5 * 60_000,
  });
}
