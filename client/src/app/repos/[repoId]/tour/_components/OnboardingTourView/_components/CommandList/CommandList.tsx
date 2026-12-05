/* CommandList — numbered commands, each with a copy button. Commands are only
   ever copied to the clipboard, never executed. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { IconBtn } from "@devdigest/ui";
import type { OnboardingCommand } from "@devdigest/shared";
import { s } from "./styles";

export function CommandList({ items }: { items: OnboardingCommand[] }) {
  const t = useTranslations("onboarding.tour");
  const [copied, setCopied] = React.useState<number | null>(null);

  const copy = (i: number, command: string) => {
    void navigator.clipboard?.writeText(command).then(
      () => setCopied(i),
      () => undefined,
    );
  };

  return (
    <ol style={s.list}>
      {items.map((c, i) => (
        <li key={`${i}-${c.command}`} style={s.row}>
          <span style={s.num} aria-label={t("step", { n: i + 1 })}>
            {i + 1}
          </span>
          <code style={s.command}>
            {c.command}
            {c.note && <span style={s.note}> # {c.note}</span>}
          </code>
          <IconBtn
            icon={copied === i ? "Check" : "Copy"}
            label={copied === i ? t("copied") : t("copyLabel", { n: i + 1 })}
            onClick={() => copy(i, c.command)}
          />
        </li>
      ))}
    </ol>
  );
}
