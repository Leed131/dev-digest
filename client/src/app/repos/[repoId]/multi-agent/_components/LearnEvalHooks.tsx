/* LearnEvalHooks — "Learn" / "Turn into eval case" placeholders under a finding
   card. Disabled (with a tooltip) until the Memory / Evals features ship. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { s } from "../styles";

export function LearnEvalHooks() {
  const t = useTranslations("multiAgent");
  const tip = t("tabs.comingSoon");
  return (
    <div style={s.hooks}>
      <span title={tip}>
        <Button size="sm" kind="ghost" icon="Brain" disabled title={tip}>
          {t("tabs.learn")}
        </Button>
      </span>
      <span title={tip}>
        <Button size="sm" kind="ghost" icon="FlaskConical" disabled title={tip}>
          {t("tabs.evalCase")}
        </Button>
      </span>
    </div>
  );
}
