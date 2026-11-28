/* hooks/conventions.ts — React Query hooks for the Conventions page
   (GET/POST /repos/:id/conventions, PATCH /conventions/:id). */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { ConventionCandidate, ConventionStatus, ConventionsState } from "@devdigest/shared";

const key = (repoId: string | null | undefined) => ["conventions", repoId] as const;

export function useConventions(repoId: string | null | undefined) {
  return useQuery({
    queryKey: key(repoId),
    queryFn: () => api.get<ConventionsState>(`/repos/${repoId}/conventions`),
    enabled: !!repoId,
  });
}

/** One model call on the server; the result replaces the cached list. */
export function useExtractConventions(repoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<ConventionsState>(`/repos/${repoId}/conventions/extract`),
    onSuccess: (state) => qc.setQueryData(key(repoId), state),
  });
}

export interface UpdateConventionInput {
  id: string;
  patch: { rule?: string; status?: ConventionStatus };
}

export function useUpdateConvention(repoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: UpdateConventionInput) => api.patch<ConventionCandidate>(`/conventions/${id}`, patch),
    onSuccess: (row) =>
      qc.setQueryData<ConventionsState>(key(repoId), (prev) =>
        prev ? { ...prev, conventions: prev.conventions.map((c) => (c.id === row.id ? row : c)) } : prev,
      ),
  });
}
