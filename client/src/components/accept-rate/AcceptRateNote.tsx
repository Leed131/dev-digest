"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";

/** The denominator behind an accept rate, plus a mark when the sample is small. */
export function AcceptRateNote({
  accepted,
  decisions,
  minDecisions,
}: {
  accepted: number;
  decisions: number;
  minDecisions: number;
}) {
  const t = useTranslations("agentPerformance.accept");
  if (decisions === 0) return <span style={muted}>{t("none")}</span>;
  return (
    <span style={muted}>
      {t("ratio", { accepted, decisions })}
      {decisions < minDecisions && (
        <span title={t("smallSampleHint", { min: minDecisions })}>
          <Badge color="var(--warn)" bg="var(--warn-bg)" style={{ marginLeft: 6, padding: "1px 6px", fontSize: 11 }}>
            {t("smallSample")}
          </Badge>
        </span>
      )}
    </span>
  );
}

const muted: React.CSSProperties = { fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap" };
