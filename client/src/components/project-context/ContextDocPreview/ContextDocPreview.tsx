/* ContextDocPreview — read-only drawer with one document rendered as markdown
   (the exact text that would be injected, up to the per-document cap on the
   server) and its token count. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Drawer, ErrorState, Markdown, Skeleton } from "@devdigest/ui";
import { useContextDocContent } from "@/lib/hooks/project-context";
import { ContextDocTypeBadge } from "../ContextDocTypeBadge";
import { s } from "./styles";

export function ContextDocPreview({
  repoId,
  path,
  onClose,
}: {
  repoId: string;
  path: string;
  onClose: () => void;
}) {
  const t = useTranslations("projectContext");
  const { data, isLoading, isError } = useContextDocContent(repoId, path);
  return (
    <Drawer
      width={760}
      title={<span className="mono">{path}</span>}
      subtitle={
        data ? (
          <span style={s.meta}>
            <ContextDocTypeBadge type={data.type} /> {t("preview.tokens", { count: data.tokens })}
          </span>
        ) : undefined
      }
      onClose={onClose}
    >
      {isLoading ? (
        <Skeleton height={200} />
      ) : isError || !data ? (
        <ErrorState title={t("preview.errorTitle")} body={t("preview.errorBody")} />
      ) : (
        <div data-testid="context-doc-preview" style={s.body}>
          <Markdown>{data.content}</Markdown>
        </div>
      )}
    </Drawer>
  );
}
