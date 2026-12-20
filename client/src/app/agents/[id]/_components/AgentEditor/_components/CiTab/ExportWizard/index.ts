import type { Agent, CiInstallation } from "@devdigest/shared";

export interface ExportWizardProps {
  agent: Agent;
  open: boolean;
  onClose: () => void;
  /** When set → "Update CI config" mode: repo select limited to these, prefilled from the chosen one. */
  installations?: CiInstallation[];
}

export { ExportWizard } from "./ExportWizard";
