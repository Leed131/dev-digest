/* LearnEvalHooks — "Learn" / "Turn into eval case" placeholders rendered in a
   finding card's action row (FindingCard `extraActions`), next to Accept /
   Dismiss. Disabled (with a tooltip) until the Memory / Evals features ship. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";

export function LearnEvalHooks() {
  const t = useTranslations("multiAgent");
  const tip = t("tabs.comingSoon");
  return (
    <>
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
    </>
  );
}
