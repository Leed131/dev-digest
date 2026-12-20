/* hooks/ci-runs.ts — CI tab + CI Runs page: overview, runs list, pull-sync. */
"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CiAgentOverview, CiRun, CiSyncResult } from "@devdigest/shared";
import { api } from "../api";

export interface CiRunsFilters {
  agent_id?: string;
  repo?: string;
}

const LAST_SYNC_KEY = ["ci", "lastSync"] as const;

export function useCiAgentOverview(agentId: string) {
  return useQuery({
    queryKey: ["ci", "agent", agentId],
    queryFn: () => api.get<CiAgentOverview>(`/agents/${agentId}/ci`),
  });
}

export function useCiRuns(filters: CiRunsFilters) {
  const qs = new URLSearchParams();
  if (filters.agent_id) qs.set("agent_id", filters.agent_id);
  if (filters.repo) qs.set("repo", filters.repo);
  const q = qs.toString();
  return useQuery({
    queryKey: ["ci", "runs", filters],
    queryFn: () => api.get<CiRun[]>(`/ci/runs${q ? `?${q}` : ""}`),
  });
}

/** Last sync result (warnings + synced_at), kept in the query cache only. */
export function useCiLastSync() {
  return useQuery<CiSyncResult | null>({
    queryKey: LAST_SYNC_KEY,
    queryFn: () => null,
    enabled: false,
    staleTime: Infinity,
  });
}

/** POST /ci/sync — pulls completed GitHub Actions runs. No polling (AC-33). */
export function useCiSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<CiSyncResult>("/ci/sync"),
    onSuccess: (result) => {
      qc.setQueryData(LAST_SYNC_KEY, result);
      qc.invalidateQueries({
        queryKey: ["ci"],
        predicate: (q) => q.queryKey[1] !== "lastSync",
      });
    },
  });
}

/** Sync once when the page/tab mounts; the ref guards StrictMode double-invocation. */
export function useCiSyncOnMount() {
  const sync = useCiSync();
  const started = useRef(false);
  const { mutate } = sync;
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    mutate();
  }, [mutate]);
  return sync;
}
