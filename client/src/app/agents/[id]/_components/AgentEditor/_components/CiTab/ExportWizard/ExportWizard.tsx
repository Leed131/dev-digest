"use client";

import React, { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button, ExportWizardSteps, Modal } from "@devdigest/ui";
import { ApiError } from "@/lib/api";
import { useActiveRepo } from "@/lib/contexts/repoContext";
import { useCiExport, useCiPreview, useCiZipDownload } from "@/lib/hooks/ci-export";
import { STEP_KEYS } from "./constants";
import { ConfigureStep } from "./ConfigureStep";
import { InstallStep } from "./InstallStep";
import { PreviewStep } from "./PreviewStep";
import { TargetStep } from "./TargetStep";
import { configKey, useExportWizard, type WizardError } from "./useExportWizard";
import type { ExportWizardProps } from "./index";

function toWizardError(e: unknown): WizardError {
  if (e instanceof ApiError) {
    const field = (e.details as { field?: string } | undefined)?.field;
    return { message: e.message, code: e.code, ...(field ? { field } : {}) };
  }
  return { message: e instanceof Error ? e.message : String(e) };
}

/** Export Wizard — Target → Preview → Configure → Install. Closing discards all state. */
export function ExportWizard(props: ExportWizardProps): React.JSX.Element {
  // State lives in WizardBody, so unmounting on close resets it with no side effects (AC-5).
  if (!props.open) return <></>;
  return <WizardBody {...props} />;
}

function WizardBody({ agent, onClose, installations }: ExportWizardProps) {
  const t = useTranslations("ci.exportWizard");
  const { repos, activeRepo } = useActiveRepo();
  const repoOptions = installations ? installations.map((i) => i.repo) : repos.map((r) => r.full_name);
  const defaultRepo = installations
    ? (installations[0]?.repo ?? "")
    : (activeRepo?.full_name ?? repoOptions[0] ?? "");
  const [s, dispatch] = useExportWizard({ defaultRepo, installations });
  const previewM = useCiPreview(agent.id);
  const exportM = useCiExport(agent.id);
  const zipM = useCiZipDownload(agent.id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const runPreview = async (nextStep: number) => {
    try {
      const preview = await previewM.mutateAsync({
        repo: s.repo,
        target: "gha",
        triggers: s.triggers,
        post_as: s.postAs,
      });
      dispatch({ type: "previewed", preview, config: configKey(s) });
      dispatch({ type: "step", step: nextStep });
    } catch (e) {
      dispatch({ type: "error", error: toWizardError(e) });
    }
  };

  /** Regenerate when the config changed since the last preview, asking first if the workflow was edited (AC-10). */
  const advanceWithPreview = (nextStep: number) => {
    if (s.preview && s.lastPreviewedConfig === configKey(s)) return dispatch({ type: "step", step: nextStep });
    if (s.preview && s.workflowEdited && !window.confirm(t("regenerateConfirm"))) {
      return dispatch({ type: "step", step: nextStep });
    }
    void runPreview(nextStep);
  };

  const install = async (method = s.installMethod) => {
    const body = {
      repo: s.repo,
      target: "gha" as const,
      action: "open_pr" as const,
      triggers: s.triggers,
      post_as: s.postAs,
      workflow_contents: s.workflowText,
    };
    try {
      if (method === "pr") {
        const res = await exportM.mutateAsync(body);
        dispatch({ type: "result", prUrl: res.pr_url });
      } else {
        await zipM.mutateAsync(body);
        dispatch({ type: "result", prUrl: null });
      }
    } catch (e) {
      dispatch({ type: "error", error: toWizardError(e) });
    }
  };

  const busy = previewM.isPending || exportM.isPending || zipM.isPending;
  const canContinue =
    (s.step === 0 && s.repo !== "") || s.step === 1 || (s.step === 2 && s.triggers.length > 0);
  const onContinue = () => {
    if (s.step === 0) advanceWithPreview(1);
    else if (s.step === 1) dispatch({ type: "step", step: 2 });
    else advanceWithPreview(3);
  };
  const labels = STEP_KEYS.map((k) => t(`steps.${k}`));

  const footer = (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
      <div>
        {s.step > 0 && !s.result && (
          <Button kind="ghost" onClick={() => dispatch({ type: "step", step: s.step - 1 })} disabled={busy}>
            {t("back")}
          </Button>
        )}
      </div>
      {s.result ? (
        <Button kind="primary" onClick={onClose}>{t("close")}</Button>
      ) : s.step < 3 ? (
        <Button kind="primary" onClick={onContinue} disabled={!canContinue || busy} loading={previewM.isPending}>
          {previewM.isPending ? t("generating") : t("continue")}
        </Button>
      ) : (
        <Button kind="primary" onClick={() => void install()} disabled={busy} loading={busy}>
          {busy ? t("installing") : t("install")}
        </Button>
      )}
    </div>
  );

  return (
    <Modal
      title={installations ? t("updateTitle") : t("title")}
      subtitle={t("subtitle", { agentName: agent.name })}
      onClose={onClose}
      footer={footer}
    >
      <div style={{ padding: "18px 24px", display: "flex", flexDirection: "column", gap: 20 }}>
        <ExportWizardSteps step={s.step} labels={labels} />
        <ol style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
          {labels.map((l, i) => (
            <li key={l} aria-current={i === s.step ? "step" : undefined}>{l}</li>
          ))}
        </ol>
        {s.step === 0 && (
          <TargetStep
            repo={s.repo}
            repoOptions={repoOptions}
            onRepo={(repo) => dispatch({ type: "repo", repo, installation: installations?.find((i) => i.repo === repo) })}
            error={s.error}
          />
        )}
        {s.step === 1 && s.preview && (
          <PreviewStep
            preview={s.preview}
            workflowText={s.workflowText}
            onEditWorkflow={(text) => dispatch({ type: "editWorkflow", text })}
          />
        )}
        {s.step === 2 && (
          <ConfigureStep
            triggers={s.triggers}
            postAs={s.postAs}
            onToggleTrigger={(trigger) => dispatch({ type: "toggleTrigger", trigger })}
            onPostAs={(postAs) => dispatch({ type: "postAs", postAs })}
          />
        )}
        {s.step === 2 && s.error && <div role="alert">{s.error.message}</div>}
        {s.step === 3 && (
          <InstallStep
            repo={s.repo}
            fileCount={s.preview?.files.length ?? 0}
            method={s.installMethod}
            onMethod={(method) => dispatch({ type: "installMethod", method })}
            result={s.result}
            error={s.error}
            onZipFallback={() => {
              dispatch({ type: "installMethod", method: "zip" });
              void install("zip");
            }}
          />
        )}
      </div>
    </Modal>
  );
}
