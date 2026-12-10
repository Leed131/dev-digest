"use client";

/* evals.ts — TanStack Query hooks for the L06 Eval Pipeline
   (spec: specs/eval-pipeline.md). Runs execute in the background on the
   server; queries poll every 2 s while any run is `running`. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  EvalCaseDraft,
  EvalCaseListItem,
  EvalCaseRecord,
  EvalCaseUpsertBody,
  EvalPipelineDashboard,
  EvalRunDetail,
  EvalRunSummary,
  RunAllEvalsResult,
  StartEvalRunBody,
} from "@devdigest/shared";
import { api } from "../api";

const POLL_MS = 2000;

export const evalKeys = {
  all: ["evals"] as const,
  cases: (agentId: string) => ["evals", "cases", agentId] as const,
  runs: (agentId: string) => ["evals", "runs", agentId] as const,
  run: (runId: string) => ["evals", "run", runId] as const,
  dashboard: ["evals", "dashboard"] as const,
};

const anyRunning = (runs: EvalRunSummary[] | undefined) =>
  !!runs?.some((r) => r.status === "running");

export function useEvalCases(agentId: string | null | undefined, polling = false) {
  return useQuery({
    queryKey: evalKeys.cases(agentId ?? ""),
    queryFn: () => api.get<EvalCaseListItem[]>(`/agents/${agentId}/eval-cases`),
    enabled: !!agentId,
    refetchInterval: polling ? POLL_MS : false,
  });
}

export function useEvalRuns(agentId: string | null | undefined) {
  return useQuery({
    queryKey: evalKeys.runs(agentId ?? ""),
    queryFn: () => api.get<EvalRunSummary[]>(`/agents/${agentId}/eval-runs`),
    enabled: !!agentId,
    refetchInterval: (q) => (anyRunning(q.state.data) ? POLL_MS : false),
  });
}

export function useEvalRun(runId: string | null | undefined) {
  return useQuery({
    queryKey: evalKeys.run(runId ?? ""),
    queryFn: () => api.get<EvalRunDetail>(`/eval-runs/${runId}`),
    enabled: !!runId,
    refetchInterval: (q) => (q.state.data?.status === "running" ? POLL_MS : false),
  });
}

export function useEvalDashboard() {
  return useQuery({
    queryKey: evalKeys.dashboard,
    queryFn: () => api.get<EvalPipelineDashboard>("/eval/dashboard"),
    refetchInterval: (q) => (anyRunning(q.state.data?.recent_runs) ? POLL_MS : false),
  });
}

/** Build (do not save) a case draft from an accepted / dismissed finding. */
export function useEvalCasePreview() {
  return useMutation({
    mutationFn: (findingId: string) =>
      api.post<EvalCaseDraft>(`/findings/${findingId}/eval-case/preview`),
  });
}

export function useCreateEvalCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ agentId, body }: { agentId: string; body: EvalCaseUpsertBody }) =>
      api.post<EvalCaseRecord>(`/agents/${agentId}/eval-cases`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: evalKeys.all }),
  });
}

export function useUpdateEvalCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ caseId, body }: { caseId: string; body: Partial<EvalCaseUpsertBody> }) =>
      api.patch<EvalCaseRecord>(`/eval-cases/${caseId}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: evalKeys.all }),
  });
}

export function useDeleteEvalCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (caseId: string) => api.del<void>(`/eval-cases/${caseId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: evalKeys.all }),
  });
}

export function useStartEvalRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ agentId, body }: { agentId: string; body?: StartEvalRunBody }) =>
      api.post<EvalRunSummary>(`/agents/${agentId}/eval-runs`, body ?? {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: evalKeys.all }),
  });
}

export function useRunAllEvals() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<RunAllEvalsResult>("/eval/run-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: evalKeys.all }),
  });
}

export function usePromoteEvalRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) =>
      api.post<{ agent_id: string; version: number }>(`/eval-runs/${runId}/promote`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: evalKeys.all });
      qc.invalidateQueries({ queryKey: ["agents"] });
    },
  });
}
