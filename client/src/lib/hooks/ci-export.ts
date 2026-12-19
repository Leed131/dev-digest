/* hooks/ci-export.ts — Export-to-CI wizard: preview, PR export, zip download. */
"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  CiExport,
  CiExportInputBody,
  CiPreview,
  CiPreviewInputBody,
} from "@devdigest/shared";
import { api, API_BASE, ApiError } from "../api";

function useInvalidateCi(agentId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["ci", "agent", agentId] });
    qc.invalidateQueries({ queryKey: ["ci", "runs"] });
  };
}

export function useCiPreview(agentId: string) {
  return useMutation({
    mutationFn: (body: CiPreviewInputBody) =>
      api.post<CiPreview>(`/agents/${agentId}/ci/preview`, body),
  });
}

export function useCiExport(agentId: string) {
  const invalidate = useInvalidateCi(agentId);
  return useMutation({
    mutationFn: (body: CiExportInputBody) =>
      api.post<CiExport>(`/agents/${agentId}/ci/export`, body),
    onSuccess: invalidate,
  });
}

/** POST the export as a zip and hand the blob to the browser as a download. */
export async function downloadCiZip(agentId: string, body: CiExportInputBody): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/agents/${agentId}/ci/export.zip`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new ApiError(`Cannot reach the DevDigest engine at ${API_BASE}.`, 0, "network_error", e);
  }
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`;
    let code: string | undefined;
    let details: unknown;
    try {
      const err = (await res.json())?.error;
      if (err) ({ message = message, code, details } = err);
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(message, res.status, code, details);
  }
  const blob = await res.blob();
  const name =
    /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "devdigest-ci.zip";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function useCiZipDownload(agentId: string) {
  const invalidate = useInvalidateCi(agentId);
  return useMutation({
    mutationFn: (body: CiExportInputBody) => downloadCiZip(agentId, body),
    onSuccess: invalidate,
  });
}
