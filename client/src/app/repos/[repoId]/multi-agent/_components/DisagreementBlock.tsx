/* DisagreementBlock — "Where agents disagree": the server's deterministic
   cross-agent finding groups, one take per completed agent. "Show only
   conflicts" (default off) hides groups every agent agreed on. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Card, SEV, Toggle } from "@devdigest/ui";
import type { AgentColumn, Conflict } from "@devdigest/shared";
import { s } from "../styles";

export function DisagreementBlock({ columns, groups }: { columns: AgentColumn[]; groups: Conflict[] }) {
  const t = useTranslations("multiAgent");
  const [onlyConflicts, setOnlyConflicts] = React.useState(false);
  const doneCount = columns.filter((c) => c.status === "done").length;
  const visible = onlyConflicts ? groups.filter((g) => g.is_conflict) : groups;

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10 }} aria-labelledby="disagree-heading">
      <div style={s.spread}>
        <h2 id="disagree-heading" style={s.h2}>
          {t("disagree.heading")}
        </h2>
        <label style={{ ...s.row, gap: 8, fontSize: 13, color: "var(--text-secondary)" }}>
          <Toggle on={onlyConflicts} onChange={setOnlyConflicts} size={14} />
          {t("disagree.onlyConflicts")}
        </label>
      </div>

      {doneCount < 2 ? (
        <span style={s.muted}>{t("disagree.needsTwo")}</span>
      ) : visible.length === 0 ? (
        <span style={s.muted}>{onlyConflicts ? t("disagree.noConflicts") : t("disagree.noFindings")}</span>
      ) : (
        <ul style={s.groupList}>
          {visible.map((g) => (
            <li key={g.group_id}>
              <Card>
                <div style={s.group}>
                  <div style={s.spread}>
                    <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                      <span style={s.findingTitle}>{g.title}</span>
                      <span style={s.mono}>
                        {g.file}:{g.start_line}
                        {g.end_line !== g.start_line ? `-${g.end_line}` : ""}
                      </span>
                    </span>
                    {g.is_conflict && <span style={s.conflictTag}>{t("disagree.conflict")}</span>}
                  </div>
                  <div style={s.takes}>
                    {g.takes.map((take) => (
                      <div key={take.run_id} style={s.take}>
                        <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)" }}>
                          {take.persona}
                        </span>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: take.verdict === "ignored" ? "var(--text-muted)" : SEV[take.verdict].c,
                          }}
                        >
                          {take.verdict === "ignored" ? t("disagree.didNotFlag") : SEV[take.verdict].label}
                        </span>
                        {take.note && <span style={s.takeNote}>{take.note}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
