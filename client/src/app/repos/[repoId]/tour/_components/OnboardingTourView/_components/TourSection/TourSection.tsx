/* TourSection — collapsible card with a stable anchor id. The toggle button
   exposes aria-expanded; the "grounded in N files" footer is part of the body. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, type IconName } from "@devdigest/ui";
import { s } from "./styles";

export function TourSection({
  anchor,
  title,
  icon,
  grounded,
  children,
}: {
  anchor: string;
  title: string;
  icon: IconName;
  grounded: number;
  children: React.ReactNode;
}) {
  const t = useTranslations("onboarding.tour");
  const [open, setOpen] = React.useState(true);
  const I = Icon[icon];
  return (
    <section id={anchor} style={s.card} aria-labelledby={`${anchor}-title`}>
      <h2 style={s.heading} id={`${anchor}-title`}>
        <button
          type="button"
          style={s.toggle}
          aria-expanded={open}
          aria-controls={`${anchor}-body`}
          title={t(open ? "collapse" : "expand", { section: title })}
          onClick={() => setOpen((o) => !o)}
        >
          <span style={s.iconBox} aria-hidden>
            <I size={16} />
          </span>
          <span style={s.title}>{title}</span>
          <Icon.ChevronDown size={16} style={s.chevron(open)} aria-hidden />
        </button>
      </h2>
      <div id={`${anchor}-body`} style={s.body} hidden={!open}>
        {children}
        <div style={s.grounded}>{t("grounded", { count: grounded })}</div>
      </div>
    </section>
  );
}
