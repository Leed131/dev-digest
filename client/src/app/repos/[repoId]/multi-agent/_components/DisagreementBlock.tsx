/* DisagreementBlock — "Where agents disagree": the server's deterministic
   cross-agent finding groups, one take per completed agent. "Show only
   conflicts" (default off) hides groups every agent agreed on. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SEV, Toggle } from "@devdigest/ui";
import type { AgentColumn, Conflict } from "@devdigest/shared";
import { s } from "../styles";

export function DisagreementBlock({ columns, groups }: { columns: AgentColumn[]; groups: Conflict[] }) {
  const t = useTranslations("multiAgent");
  const [onlyConflicts, setOnlyConflicts] = React.useState(false);
  const doneCount = columns.filter((c) => c.status === "done").length;
  const visible = onlyConflicts ? groups.filter((g) => g.is_conflict) : groups;

  return (
    <section style={s.disagree} aria-labelledby="disagree-heading">
      <div style={s.spread}>
        <h2 id="disagree-heading" style={s.h2}>
          {t("disagree.heading")}
        </h2>
        <label style={{ ...s.row, gap: 8, fontSize: 12, color: "var(--text-secondary)" }}>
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
            <li key={g.group_id} style={s.group}>
              <div style={s.groupHead}>
                <Icon.Code size={13} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                <span style={s.groupFile}>
                  {g.file}:{g.start_line}
                  {g.end_line !== g.start_line ? `-${g.end_line}` : ""}
                </span>
                <span style={s.groupTitle}>{g.title}</span>
                {g.is_conflict && <span style={s.conflictTag}>{t("disagree.conflict")}</span>}
              </div>
              <div style={{ ...s.takes, gridTemplateColumns: `repeat(${Math.max(g.takes.length, 1)}, minmax(0, 1fr))` }}>
                {g.takes.map((take) => {
                  const sev = take.verdict === "ignored" ? null : SEV[take.verdict];
                  const ignored = sev === null;
                  return (
                    <div key={take.run_id} style={s.take}>
                      <span style={s.takePersona}>{take.persona}</span>
                      <span style={s.takeVerdict}>
                        <span
                          aria-hidden
                          style={{ ...s.takeDot, background: sev ? sev.c : "var(--text-muted)" }}
                        />
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: sev ? sev.c : "var(--text-muted)",
                            textTransform: ignored ? "none" : "uppercase",
                            letterSpacing: ignored ? 0 : "0.03em",
                          }}
                        >
                          {sev ? sev.label : t("disagree.didNotFlag")}
                        </span>
                      </span>
                      {take.note && <span style={s.takeNote}>{take.note}</span>}
                    </div>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
