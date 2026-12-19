import { useReducer } from "react";
import type { CiInstallation, CiPostAs, CiPreview, CiTrigger } from "@devdigest/shared";
import { ALL_TRIGGERS, DEFAULT_POST_AS, DEFAULT_TRIGGERS } from "./constants";

export type InstallMethod = "pr" | "zip";

export interface WizardError {
  message: string;
  code?: string;
  field?: string;
}

export interface WizardState {
  step: number;
  repo: string;
  triggers: CiTrigger[];
  postAs: CiPostAs;
  preview: CiPreview | null;
  workflowText: string;
  workflowEdited: boolean;
  /** Config key (repo|triggers|post_as) the current preview was generated from. */
  lastPreviewedConfig: string | null;
  installMethod: InstallMethod;
  result: { prUrl: string | null } | null;
  error: WizardError | null;
}

export type WizardAction =
  | { type: "step"; step: number }
  | { type: "repo"; repo: string; installation?: CiInstallation }
  | { type: "toggleTrigger"; trigger: CiTrigger }
  | { type: "postAs"; postAs: CiPostAs }
  | { type: "previewed"; preview: CiPreview; config: string }
  | { type: "editWorkflow"; text: string }
  | { type: "installMethod"; method: InstallMethod }
  | { type: "result"; prUrl: string | null }
  | { type: "error"; error: WizardError | null };

export function configKey(s: Pick<WizardState, "repo" | "triggers" | "postAs">): string {
  return `${s.repo}|${ALL_TRIGGERS.filter((t) => s.triggers.includes(t)).join(",")}|${s.postAs}`;
}

function prefill(installation?: CiInstallation): Pick<WizardState, "triggers" | "postAs"> {
  if (!installation) return { triggers: DEFAULT_TRIGGERS, postAs: DEFAULT_POST_AS };
  const triggers = ALL_TRIGGERS.filter((t) => installation.triggers.includes(t));
  return {
    triggers: triggers.length > 0 ? triggers : DEFAULT_TRIGGERS,
    postAs: installation.post_as,
  };
}

function reducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case "step":
      return { ...state, step: action.step, error: null };
    case "repo":
      return { ...state, repo: action.repo, ...(action.installation ? prefill(action.installation) : {}), error: null };
    case "toggleTrigger": {
      const on = state.triggers.includes(action.trigger);
      const triggers = on ? state.triggers.filter((t) => t !== action.trigger) : [...state.triggers, action.trigger];
      return { ...state, triggers };
    }
    case "postAs":
      return { ...state, postAs: action.postAs };
    case "previewed": {
      const workflow = action.preview.files.find((f) => f.kind === "workflow");
      return {
        ...state,
        preview: action.preview,
        workflowText: workflow?.contents ?? "",
        workflowEdited: false,
        lastPreviewedConfig: action.config,
        error: null,
      };
    }
    case "editWorkflow":
      return { ...state, workflowText: action.text, workflowEdited: true };
    case "installMethod":
      return { ...state, installMethod: action.method, error: null };
    case "result":
      return { ...state, result: { prUrl: action.prUrl }, error: null };
    case "error":
      return { ...state, error: action.error };
  }
}

export function useExportWizard(opts: { defaultRepo: string; installations?: CiInstallation[] }) {
  return useReducer(reducer, undefined, (): WizardState => {
    const installation = opts.installations?.find((i) => i.repo === opts.defaultRepo);
    return {
      step: 0,
      repo: opts.defaultRepo,
      ...prefill(installation),
      preview: null,
      workflowText: "",
      workflowEdited: false,
      lastPreviewedConfig: null,
      installMethod: "pr",
      result: null,
      error: null,
    };
  });
}
