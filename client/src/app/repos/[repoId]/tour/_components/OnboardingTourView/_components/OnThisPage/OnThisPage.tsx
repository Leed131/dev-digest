/* OnThisPage — left anchor navigation over the visible tour sections. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { s } from "./styles";

export function OnThisPage({ items }: { items: { anchor: string; title: string }[] }) {
  const t = useTranslations("onboarding.tour");
  const [active, setActive] = React.useState(items[0]?.anchor ?? "");
  return (
    <nav aria-label={t("onThisPageLabel")} style={s.nav}>
      <p style={s.label}>{t("onThisPage")}</p>
      <ul style={s.list}>
        {items.map((it) => (
          <li key={it.anchor}>
            <a
              href={`#${it.anchor}`}
              style={s.link(active === it.anchor)}
              aria-current={active === it.anchor ? "location" : undefined}
              onClick={() => setActive(it.anchor)}
            >
              {it.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
