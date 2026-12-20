import type { CiPostAs, CiTarget, CiTrigger } from "@devdigest/shared";

export const STEP_KEYS = ["target", "preview", "configure", "install"] as const;

export const TARGETS: { key: CiTarget; enabled: boolean }[] = [
  { key: "gha", enabled: true },
  { key: "circle", enabled: false },
  { key: "jenkins", enabled: false },
  { key: "cli", enabled: false },
];

export const ALL_TRIGGERS: CiTrigger[] = ["opened", "synchronize", "reopened"];
export const DEFAULT_TRIGGERS: CiTrigger[] = ["opened", "synchronize"];
export const DEFAULT_POST_AS: CiPostAs = "github_review";

/** i18n key suffix per post-as mode (`postAs.<k>`, `postAsHints.<k>`). */
export const POST_AS_OPTIONS: { value: CiPostAs; key: string }[] = [
  { value: "github_review", key: "githubReview" },
  { value: "pr_comment", key: "prComment" },
  { value: "none", key: "none" },
];
