/* hooks/project-context.ts — React Query hooks for the Project Context Folder:
   attachable repo documents, preview, and the ordered attached paths of an
   agent or a skill. Only paths are stored; text is read by the server per run. */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import type {
  AgentContextDocs,
  ContextDocContent,
  ContextDocList,
  SkillContextDocs,
} from "@devdigest/shared";

/** Attachable `.md` documents of a repo (default-branch tip). */
export function useContextDocs(repoId: string | null | undefined) {
  return useQuery({
    queryKey: ["context-docs", repoId],
    queryFn: () => api.get<ContextDocList>(`/repos/${repoId}/context-docs`),
    enabled: !!repoId,
  });
}

/** Preview text + exact token count of one document. */
export function useContextDocContent(repoId: string | null | undefined, path: string | null) {
  return useQuery({
    queryKey: ["context-doc", repoId, path],
    queryFn: () =>
      api.get<ContextDocContent>(`/repos/${repoId}/context-docs/content?path=${encodeURIComponent(path ?? "")}`),
    enabled: !!repoId && !!path,
  });
}

export function useAgentContextDocs(agentId: string | null | undefined) {
  return useQuery({
    queryKey: ["agent-context-docs", agentId],
    queryFn: () => api.get<AgentContextDocs>(`/agents/${agentId}/context-docs`),
    enabled: !!agentId,
  });
}

export function useSetAgentContextDocs(agentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (paths: string[]) => api.put<AgentContextDocs>(`/agents/${agentId}/context-docs`, { paths }),
    onSuccess: (data) => {
      qc.setQueryData(["agent-context-docs", agentId], data);
      // "used by N agents" changes with every attachment
      qc.invalidateQueries({ queryKey: ["context-docs"] });
    },
  });
}

export function useSkillContextDocs(skillId: string | null | undefined) {
  return useQuery({
    queryKey: ["skill-context-docs", skillId],
    queryFn: () => api.get<SkillContextDocs>(`/skills/${skillId}/context-docs`),
    enabled: !!skillId,
  });
}

export function useSetSkillContextDocs(skillId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (paths: string[]) => api.put<SkillContextDocs>(`/skills/${skillId}/context-docs`, { paths }),
    onSuccess: (data) => {
      qc.setQueryData(["skill-context-docs", skillId], data);
      qc.invalidateQueries({ queryKey: ["context-docs"] });
      // agents using this skill inherit the documents
      qc.invalidateQueries({ queryKey: ["agent-context-docs"] });
    },
  });
}
