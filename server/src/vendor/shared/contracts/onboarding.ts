import { z } from 'zod';

/**
 * Onboarding tour (`GET /repos/:repoId/onboarding`, `POST .../generate`).
 *
 * `OnboardingTourStored` is the document persisted in `onboarding.json`;
 * `OnboardingTour` is the API DTO (stored + derived `is_stale`, `repo_full_name`).
 * The legacy `Onboarding` type in `knowledge.ts` is unrelated and untouched.
 */

export const OnboardingStatus = z.enum(['ready', 'skeleton_index_degraded', 'skeleton_llm_failed']);
export type OnboardingStatus = z.infer<typeof OnboardingStatus>;

export const OnboardingDiagramNode = z.object({
  id: z.string(),
  label: z.string(),
});
export type OnboardingDiagramNode = z.infer<typeof OnboardingDiagramNode>;

export const OnboardingDiagramEdge = z.object({
  from: z.string(),
  to: z.string(),
  weight: z.number(),
});
export type OnboardingDiagramEdge = z.infer<typeof OnboardingDiagramEdge>;

export const OnboardingDiagram = z.object({
  nodes: z.array(OnboardingDiagramNode),
  edges: z.array(OnboardingDiagramEdge),
});
export type OnboardingDiagram = z.infer<typeof OnboardingDiagram>;

export const OnboardingArchitectureSection = z.object({
  prose: z.string(),
  diagram: OnboardingDiagram,
  grounded_count: z.number().int().nonnegative(),
});
export type OnboardingArchitectureSection = z.infer<typeof OnboardingArchitectureSection>;

export const OnboardingCriticalPath = z.object({
  path: z.string(),
  reason: z.string(),
});
export type OnboardingCriticalPath = z.infer<typeof OnboardingCriticalPath>;

export const OnboardingCriticalPathsSection = z.object({
  items: z.array(OnboardingCriticalPath),
  grounded_count: z.number().int().nonnegative(),
});
export type OnboardingCriticalPathsSection = z.infer<typeof OnboardingCriticalPathsSection>;

export const OnboardingCommand = z.object({
  command: z.string(),
  note: z.string(),
});
export type OnboardingCommand = z.infer<typeof OnboardingCommand>;

export const OnboardingRunLocallySection = z.object({
  items: z.array(OnboardingCommand),
  grounded_count: z.number().int().nonnegative(),
});
export type OnboardingRunLocallySection = z.infer<typeof OnboardingRunLocallySection>;

export const OnboardingReadingItem = z.object({
  path: z.string(),
  /** PageRank x (1 + hotness). */
  score: z.number(),
  why: z.string(),
});
export type OnboardingReadingItem = z.infer<typeof OnboardingReadingItem>;

export const OnboardingReadingPathSection = z.object({
  items: z.array(OnboardingReadingItem),
  grounded_count: z.number().int().nonnegative(),
});
export type OnboardingReadingPathSection = z.infer<typeof OnboardingReadingPathSection>;

export const OnboardingFirstTask = z.object({
  title: z.string(),
  detail: z.string(),
  paths: z.array(z.string()),
});
export type OnboardingFirstTask = z.infer<typeof OnboardingFirstTask>;

export const OnboardingFirstTasksSection = z.object({
  /** null in skeleton statuses (the section is hidden). */
  items: z.array(OnboardingFirstTask).nullable(),
  grounded_count: z.number().int().nonnegative(),
});
export type OnboardingFirstTasksSection = z.infer<typeof OnboardingFirstTasksSection>;

export const OnboardingSections = z.object({
  architecture: OnboardingArchitectureSection,
  critical_paths: OnboardingCriticalPathsSection,
  run_locally: OnboardingRunLocallySection,
  reading_path: OnboardingReadingPathSection,
  first_tasks: OnboardingFirstTasksSection,
});
export type OnboardingSections = z.infer<typeof OnboardingSections>;

export const OnboardingTourStored = z.object({
  version: z.number().int(),
  status: OnboardingStatus,
  /** Machine-readable reason for a skeleton status (e.g. `index_degraded`, `no_clone`). */
  reason: z.string().nullable(),
  head_sha: z.string().nullable(),
  /** N: files considered for the tour. */
  files_considered: z.number().int().nonnegative(),
  /** M: total files in the repository tree. */
  files_total: z.number().int().nonnegative(),
  files_indexed: z.number().int().nonnegative(),
  hotness_available: z.boolean(),
  sections: OnboardingSections,
  model: z.string().nullable(),
  provider: z.string().nullable(),
  tokens_in: z.number().int().nonnegative(),
  tokens_out: z.number().int().nonnegative(),
  cost_usd: z.number().nonnegative().nullable(),
  generated_at: z.string(),
});
export type OnboardingTourStored = z.infer<typeof OnboardingTourStored>;

export const OnboardingTour = OnboardingTourStored.extend({
  /** Derived in the DTO: stored head_sha differs from the current one. */
  is_stale: z.boolean(),
  repo_full_name: z.string(),
});
export type OnboardingTour = z.infer<typeof OnboardingTour>;

export const OnboardingIndexInfo = z.object({
  status: z.enum(['full', 'partial', 'degraded', 'failed', 'none']),
  files_indexed: z.number().int().nonnegative(),
  head_sha: z.string().nullable(),
});
export type OnboardingIndexInfo = z.infer<typeof OnboardingIndexInfo>;

export const OnboardingGetResponse = z.object({
  tour: OnboardingTour.nullable(),
  index: OnboardingIndexInfo,
});
export type OnboardingGetResponse = z.infer<typeof OnboardingGetResponse>;
