/* DirDiagram — plain CSS box diagram of the directory dependency graph
   (no diagram library). Nodes are laid out in columns by depth; the edge list
   underneath carries the same information as text for assistive technology. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { OnboardingDiagram } from "@devdigest/shared";
import { diagramColumns } from "../../helpers";
import { s } from "./styles";

export function DirDiagram({ diagram }: { diagram: OnboardingDiagram }) {
  const t = useTranslations("onboarding.tour");
  if (diagram.nodes.length === 0) return null;
  const labelOf = new Map(diagram.nodes.map((n) => [n.id, n.label]));
  const columns = diagramColumns(diagram);
  return (
    <figure style={{ margin: 0 }} aria-label={t("diagram.label")}>
      <div style={s.box}>
        <div style={s.cols}>
          {columns.map((col, i) => (
            <React.Fragment key={i}>
              {i > 0 && (
                <span style={s.arrow} aria-hidden>
                  →
                </span>
              )}
              <div style={s.col}>
                {col.map((n) => (
                  <div key={n.id} style={s.node}>
                    {n.label}
                  </div>
                ))}
              </div>
            </React.Fragment>
          ))}
        </div>
        {diagram.edges.length > 0 && (
          <ul style={s.edges}>
            {diagram.edges.map((e, i) => (
              <li key={`${e.from}-${e.to}-${i}`}>
                {t("diagram.edge", { from: labelOf.get(e.from) ?? e.from, to: labelOf.get(e.to) ?? e.to })}
              </li>
            ))}
          </ul>
        )}
      </div>
    </figure>
  );
}
