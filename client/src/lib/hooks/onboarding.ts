/* hooks/onboarding.ts — React Query hooks for the per-repo onboarding tour.
   GET reads the stored tour (never calls the LLM); POST generates a new one
   synchronously (one LLM call) and replaces the stored row. */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type { OnboardingGetResponse, OnboardingTour } from "@devdigest/shared";

export const onboardingKey = (repoId: string | null | undefined) => ["onboarding", repoId] as const;

/** Stored tour + index summary of a repo. */
export function useOnboarding(repoId: string | null | undefined) {
  return useQuery({
    queryKey: onboardingKey(repoId),
    queryFn: () => api.get<OnboardingGetResponse>(`/repos/${repoId}/onboarding`),
    enabled: !!repoId,
  });
}

/** Generate (or regenerate) the tour; the response replaces the cached tour. */
export function useGenerateOnboarding(repoId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<OnboardingTour>(`/repos/${repoId}/onboarding/generate`),
    onSuccess: (tour) => {
      qc.setQueryData<OnboardingGetResponse>(onboardingKey(repoId), (prev) => ({
        index: prev?.index ?? { status: "none", files_indexed: tour.files_indexed, head_sha: tour.head_sha },
        tour,
      }));
      qc.invalidateQueries({ queryKey: onboardingKey(repoId) });
    },
  });
}
