/* ContextDocTypeBadge — colored document type chip (specs / docs / insights / other). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import type { ContextDocType } from "@devdigest/shared";
import { CONTEXT_DOC_TYPE_COLORS } from "./constants";

export function ContextDocTypeBadge({ type }: { type: ContextDocType }) {
  const t = useTranslations("projectContext");
  const c = CONTEXT_DOC_TYPE_COLORS[type];
  return (
    <Badge color={c.color} bg={c.bg}>
      {t(`type.${type}`)}
    </Badge>
  );
}
