/* TourSections — the five collapsible sections in fixed order. First tasks is
   hidden entirely while the tour is a skeleton (its items are null). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { OnboardingTour } from "@devdigest/shared";
import { splitInlineCode, visibleSections } from "../../helpers";
import { CommandList } from "../CommandList";
import { DirDiagram } from "../DirDiagram";
import { FileRow } from "../FileRow";
import { TourSection } from "../TourSection";
import { s } from "./styles";

export function TourSections({ tour }: { tour: OnboardingTour }) {
  const t = useTranslations("onboarding.tour");
  const { sections } = tour;
  const empty = <p style={s.empty}>{t("emptySection")}</p>;

  const body = (key: string): React.ReactNode => {
    switch (key) {
      case "architecture":
        return (
          <>
            <p style={s.prose}>
              {splitInlineCode(sections.architecture.prose).map((p, i) =>
                p.code ? (
                  <code key={i} style={s.code}>
                    {p.text}
                  </code>
                ) : (
                  <React.Fragment key={i}>{p.text}</React.Fragment>
                ),
              )}
            </p>
            <DirDiagram diagram={sections.architecture.diagram} />
          </>
        );
      case "critical_paths":
        return sections.critical_paths.items.length === 0 ? (
          empty
        ) : (
          <ul style={s.list}>
            {sections.critical_paths.items.map((it) => (
              <FileRow key={it.path} path={it.path} reason={it.reason} repoFullName={tour.repo_full_name} headSha={tour.head_sha} />
            ))}
          </ul>
        );
      case "run_locally":
        return sections.run_locally.items.length === 0 ? empty : <CommandList items={sections.run_locally.items} />;
      case "reading_path":
        return sections.reading_path.items.length === 0 ? (
          empty
        ) : (
          <ol style={s.list}>
            {sections.reading_path.items.map((it, i) => (
              <li key={it.path} style={s.readingRow}>
                <span style={s.badge} aria-hidden>
                  {i + 1}
                </span>
                <div>
                  <div style={s.path}>{it.path}</div>
                  <div style={s.why}>{it.why}</div>
                </div>
              </li>
            ))}
          </ol>
        );
      default:
        return (
          <ul style={s.list}>
            {(sections.first_tasks.items ?? []).map((task) => (
              <li key={task.title}>
                <div style={s.taskTitle}>{task.title}</div>
                <p style={s.taskDetail}>{task.detail}</p>
                {task.paths.map((p) => (
                  <div key={p} style={s.path}>
                    {p}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        );
    }
  };

  return (
    <div style={s.stack}>
      {visibleSections(tour).map((sec) => (
        <TourSection
          key={sec.key}
          anchor={sec.anchor}
          title={t(sec.titleKey)}
          icon={sec.icon}
          grounded={sections[sec.key].grounded_count}
        >
          {body(sec.key)}
        </TourSection>
      ))}
    </div>
  );
}
