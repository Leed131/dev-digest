/* SkillTypeBadge — colored type chip (rubric / convention / security / custom).
   Shared by the Skills page and the Agent editor's Skills tab. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import type { SkillType } from "@devdigest/shared";
import { SKILL_TYPE_COLORS } from "./constants";

export function SkillTypeBadge({ type }: { type: SkillType }) {
  const t = useTranslations("skills");
  const c = SKILL_TYPE_COLORS[type];
  return (
    <Badge color={c.color} bg={c.bg}>
      {t(`type.${type}`)}
    </Badge>
  );
}
