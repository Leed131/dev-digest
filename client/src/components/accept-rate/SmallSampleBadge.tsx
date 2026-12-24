"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";

/** Marks an accept rate that rests on too few decisions; renders nothing otherwise. */
export function SmallSampleBadge({ decisions, minDecisions }: { decisions: number; minDecisions: number }) {
  const t = useTranslations("agentPerformance.accept");
  if (decisions === 0 || decisions >= minDecisions) return null;
  return (
    <span title={t("smallSampleHint", { min: minDecisions })}>
      <Badge color="var(--warn)" bg="var(--warn-bg)" style={{ marginLeft: 6, padding: "1px 6px", fontSize: 11 }}>
        {t("smallSample")}
      </Badge>
    </span>
  );
}
