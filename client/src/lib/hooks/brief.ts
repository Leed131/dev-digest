/* hooks/brief.ts — React Query hooks for the PR Brief (model-written summary,
   risk areas and review focus). GET never calls the model; only the explicit
   POST does, and it is never retried automatically. */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { PrBriefRecord } from "@devdigest/shared";

/** The stored brief for a PR (`null` before the first generation). */
export function usePrBrief(prId: string | null | undefined) {
  return useQuery({
    queryKey: ["pr-brief", prId],
    queryFn: () => api.get<PrBriefRecord | null>(`/pulls/${prId}/brief`),
    enabled: !!prId,
  });
}

/** Generate (or regenerate) the brief. On error the cached brief stays as is. */
export function useGenerateBrief(prId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<PrBriefRecord>(`/pulls/${prId}/brief`),
    retry: false,
    onSuccess: (record) => qc.setQueryData(["pr-brief", prId], record),
  });
}
