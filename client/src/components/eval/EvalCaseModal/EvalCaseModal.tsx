/* EvalCaseModal — preview / edit an eval case (design 6).
   Three entry points:
   - "draft": built from an accepted / dismissed finding (nothing saved yet);
   - "edit":  a saved case from the agent's Evals tab;
   - "new":   a manual case (paste a diff).
   Save is disabled while the expected-output JSON is invalid (AC-5). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Icon, Modal, Toggle } from "@devdigest/ui";
import type { EvalCaseDraft, EvalCaseListItem, EvalCaseSource, EvalCaseUpsertBody } from "@devdigest/shared";
import { useCreateEvalCase, useStartEvalRun, useUpdateEvalCase } from "@/lib/hooks/evals";
import { ApiError } from "@/lib/api";
import { notify } from "@/lib/contexts/toast";
import { expectationSkeleton, money, parseExpectations } from "../helpers";
import { s } from "./styles";

export type EvalCaseModalMode =
  | { kind: "draft"; draft: EvalCaseDraft }
  | { kind: "edit"; item: EvalCaseListItem; agentName: string }
  | { kind: "new"; agentId: string; agentName: string };

type InputTab = "diff" | "files" | "meta";

function initial(mode: EvalCaseModalMode) {
  if (mode.kind === "draft")
    return {
      agentId: mode.draft.agent_id,
      agentName: mode.draft.agent_name,
      name: mode.draft.case.name,
      diff: mode.draft.case.input_diff,
      expectations: mode.draft.case.expectations,
      status: mode.draft.case.status ?? "active",
      source: mode.draft.source as EvalCaseSource | null,
      sourceFindingId: mode.draft.source.finding_id as string | null,
    };
  if (mode.kind === "edit")
    return {
      agentId: mode.item.owner_id,
      agentName: mode.agentName,
      name: mode.item.name,
      diff: mode.item.input_diff,
      expectations: mode.item.expectations,
      status: mode.item.status,
      source: mode.item.source,
      sourceFindingId: mode.item.source_finding_id,
    };
  return {
    agentId: mode.agentId,
    agentName: mode.agentName,
    name: "",
    diff: "",
    expectations: [],
    status: "active" as const,
    source: null,
    sourceFindingId: null,
  };
}

export function EvalCaseModal({
  mode,
  onClose,
  onSaved,
}: {
  mode: EvalCaseModalMode;
  onClose: () => void;
  onSaved?: (caseId: string) => void;
}) {
  const t = useTranslations("eval");
  const init = React.useMemo(() => initial(mode), [mode]);
  const [name, setName] = React.useState(init.name);
  const [diff, setDiff] = React.useState(init.diff);
  const [json, setJson] = React.useState(JSON.stringify(init.expectations, null, 2));
  const [tab, setTab] = React.useState<InputTab>("diff");
  const [runOnSave, setRunOnSave] = React.useState(mode.kind === "edit");
  const [error, setError] = React.useState<string | null>(null);

  const create = useCreateEvalCase();
  const update = useUpdateEvalCase();
  const run = useStartEvalRun();
  const parsed = parseExpectations(json);
  const diffLocked = !!init.sourceFindingId;
  const isDraft = init.status === "draft";
  const saving = create.isPending || update.isPending;
  const canSave = parsed.ok && name.trim().length > 0 && diff.trim().length > 0 && !saving;
  const last = mode.kind === "edit" ? mode.item.last_result : null;

  const save = async () => {
    if (!parsed.ok) return;
    setError(null);
    const body: EvalCaseUpsertBody = {
      name: name.trim(),
      input_diff: diff,
      expectations: parsed.value,
      // Confirming a dismissed-finding draft activates it (AC-4).
      status: isDraft ? "active" : init.status,
      source_finding_id: init.sourceFindingId,
    };
    try {
      const saved =
        mode.kind === "edit"
          ? await update.mutateAsync({ caseId: mode.item.id, body })
          : await create.mutateAsync({ agentId: init.agentId, body });
      if (runOnSave)
        run.mutate(
          { agentId: init.agentId, body: { scope: "case", case_id: saved.id } },
          { onError: (e) => notify.error((e as Error).message) },
        );
      onSaved?.(saved.id);
      onClose();
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : String(e));
    }
  };

  const runNow = () => {
    if (mode.kind !== "edit") return;
    run.mutate(
      { agentId: init.agentId, body: { scope: "case", case_id: mode.item.id } },
      { onError: (e) => notify.error((e as Error).message) },
    );
  };

  const addSkeleton = () => {
    const base = parsed.ok ? parsed.value : [];
    setJson(JSON.stringify([...base, expectationSkeleton(diff)], null, 2));
  };

  const files = React.useMemo(
    () => [...diff.matchAll(/^\+\+\+ b\/(.+)$/gm)].map((m) => m[1]!),
    [diff],
  );

  const footer = (
    <div style={s.footer}>
      <div style={s.toggleRow}>
        <Toggle on={runOnSave} onChange={setRunOnSave} />
        <span>{t("caseModal.runOnSave")}</span>
      </div>
      <Button kind="secondary" onClick={onClose}>
        {t("caseModal.cancel")}
      </Button>
      <Button
        kind="secondary"
        icon="Play"
        disabled={mode.kind !== "edit" || run.isPending}
        loading={run.isPending}
        onClick={runNow}
      >
        {t("caseModal.runCase")}
      </Button>
      <Button kind="primary" icon="Check" disabled={!canSave} loading={saving} onClick={save}>
        {isDraft ? t("caseModal.confirm") : t("caseModal.save")}
      </Button>
    </div>
  );

  return (
    <Modal
      width={1100}
      title={mode.kind === "new" ? t("caseModal.titleNew") : t("caseModal.title", { name })}
      subtitle={t("caseModal.subtitle", { agent: init.agentName })}
      onClose={onClose}
      footer={footer}
    >
      <div style={s.grid}>
        <div style={s.left}>
          <label style={s.label} htmlFor="eval-case-name">
            {t("caseModal.name")}
            <span style={s.req}>*</span>
          </label>
          <input
            id="eval-case-name"
            className="mono"
            style={s.input}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div style={{ ...s.label, marginTop: 10 }}>{t("caseModal.input")}</div>
          <div style={s.tabs} role="tablist">
            {(["diff", "files", "meta"] as const).map((k) => (
              <button key={k} role="tab" aria-selected={tab === k} style={s.tab(tab === k)} onClick={() => setTab(k)}>
                {t(`caseModal.tabs.${k}`)}
              </button>
            ))}
          </div>
          {tab === "diff" &&
            (diffLocked ? (
              <>
                <div className="mono" style={s.diffBox} data-testid="eval-case-diff">
                  {diff.split("\n").map((line, i) => (
                    <div key={i} style={s.diffLine(line.startsWith("+++") || line.startsWith("---") ? " " : line[0] ?? " ")}>
                      {line || " "}
                    </div>
                  ))}
                </div>
                <div style={s.hint}>{t("caseModal.diffLocked")}</div>
              </>
            ) : (
              <textarea
                className="mono"
                aria-label={t("caseModal.tabs.diff")}
                style={s.textarea}
                placeholder={t("caseModal.diffPlaceholder")}
                value={diff}
                onChange={(e) => setDiff(e.target.value)}
              />
            ))}
          {tab === "files" && (
            <div>
              {files.length === 0 && <div style={s.muted}>{t("caseModal.filesEmpty")}</div>}
              {files.map((f) => (
                <div key={f} className="mono" style={s.metaRow}>
                  <Icon.File size={14} />
                  <span>
                    {f}
                    <span style={s.muted}>
                      {" · "}
                      {t("caseModal.expectations", {
                        n: parsed.ok ? parsed.value.filter((e) => e.file === f).length : 0,
                      })}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
          {tab === "meta" &&
            (init.source ? (
              <div>
                <div style={s.metaRow}>
                  <span style={s.muted}>{t("caseModal.metaPr")}</span>
                  <span className="mono">
                    {init.source.repo} #{init.source.pr_number}
                  </span>
                </div>
                <div style={s.metaRow}>
                  <span style={s.muted}>{t("caseModal.metaFinding")}</span>
                  <span className="mono">{init.source.finding_id}</span>
                </div>
                <div style={s.metaRow}>
                  <span style={s.muted}>{t("caseModal.metaState")}</span>
                  <span>{init.source.finding_state}</span>
                </div>
              </div>
            ) : (
              <div style={s.muted}>{t("caseModal.metaNone")}</div>
            ))}
        </div>

        <div style={s.right}>
          <div style={s.rightHead}>
            <span style={s.label}>{t("caseModal.expected")}</span>
            <span style={s.badge(parsed.ok)} data-testid="json-badge">
              {parsed.ok ? <Icon.Check size={12} /> : <Icon.X size={12} />}
              {parsed.ok ? t("caseModal.validJson") : t("caseModal.invalidJson")}
            </span>
            <span style={{ marginLeft: "auto" }}>
              <Button kind="secondary" size="sm" icon="Plus" onClick={addSkeleton}>
                {t("caseModal.skeleton")}
              </Button>
            </span>
          </div>
          {isDraft && (
            <div style={s.banner("warn")}>
              <Icon.AlertTriangle size={15} style={{ color: "var(--warn)" }} />
              {t("caseModal.draftBanner")}
            </div>
          )}
          <textarea
            className="mono"
            aria-label={t("caseModal.expected")}
            style={s.textarea}
            value={json}
            onChange={(e) => setJson(e.target.value)}
            spellCheck={false}
          />
          {!parsed.ok && <div style={s.error}>{parsed.error}</div>}
          <div style={s.hint}>{t("caseModal.kindHelp")}</div>
          {last ? (
            <div style={s.banner(last.status === "passed" ? "ok" : "crit")}>
              {last.status === "passed" ? (
                <Icon.CheckCircle size={16} style={{ color: "var(--ok)" }} />
              ) : (
                <Icon.XCircle size={16} style={{ color: "var(--crit)" }} />
              )}
              <b>
                {last.status === "passed"
                  ? t("caseModal.lastPassed")
                  : last.status === "failed"
                    ? t("caseModal.lastFailed")
                    : t("caseModal.lastError")}
              </b>
              <span style={{ color: "var(--text-secondary)" }}>
                {" · "}
                {t("caseModal.lastSummary", {
                  expected: last.expected,
                  got: last.got,
                  seconds: (last.duration_ms / 1000).toFixed(1),
                  cost: money(last.cost_usd),
                })}
              </span>
            </div>
          ) : (
            mode.kind === "edit" && <div style={s.banner("muted")}>{t("caseModal.neverRun")}</div>
          )}
          {error && <div style={s.error}>{error}</div>}
        </div>
      </div>
    </Modal>
  );
}
