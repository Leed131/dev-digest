import { z } from 'zod';

/**
 * Project Context Folder: repository markdown documents (specs/, docs/,
 * insights/) that a user attaches by hand to an agent or a skill. Only
 * repo-relative PATHS are stored; text is read at run time and passed to the
 * reviewer as untrusted data.
 */

export const ContextDocType = z.enum(['specs', 'docs', 'insights', 'other']);
export type ContextDocType = z.infer<typeof ContextDocType>;

/** One listable document. `tokens` is an estimate (ceil(bytes / 4)) in the list. */
export const ContextDoc = z.object({
  path: z.string(),
  name: z.string(),
  folder: z.string(),
  type: ContextDocType,
  tokens: z.number().int().nonnegative(),
  /** Number of agents using the document (directly or through an enabled skill). */
  used_by: z.number().int().nonnegative(),
});
export type ContextDoc = z.infer<typeof ContextDoc>;

/** `GET /repos/:id/context-docs` — `available=false` + `reason` when the tree cannot be read. */
export const ContextDocList = z.object({
  repo_id: z.string(),
  ref: z.string().nullable(),
  available: z.boolean(),
  reason: z.string().nullish(),
  docs: z.array(ContextDoc),
});
export type ContextDocList = z.infer<typeof ContextDocList>;

/** `GET /repos/:id/context-docs/content?path=` — preview with exact token count. */
export const ContextDocContent = z.object({
  path: z.string(),
  type: ContextDocType,
  tokens: z.number().int().nonnegative(),
  content: z.string(),
});
export type ContextDocContent = z.infer<typeof ContextDocContent>;

/** Attached paths in order (≤ 50, de-duplicated, safe repo-relative `.md` paths). */
export const ContextDocPaths = z.object({
  paths: z.array(z.string()).max(50),
});
export type ContextDocPaths = z.infer<typeof ContextDocPaths>;

/** A document an agent gets through one of its enabled skills (read-only in the agent UI). */
export const InheritedContextDoc = z.object({
  path: z.string(),
  skill_id: z.string(),
  skill_name: z.string(),
});
export type InheritedContextDoc = z.infer<typeof InheritedContextDoc>;

/** `GET|PUT /agents/:id/context-docs`. */
export const AgentContextDocs = z.object({
  paths: z.array(z.string()),
  inherited: z.array(InheritedContextDoc),
});
export type AgentContextDocs = z.infer<typeof AgentContextDocs>;

/** `GET|PUT /skills/:id/context-docs`. */
export const SkillContextDocs = z.object({
  paths: z.array(z.string()),
});
export type SkillContextDocs = z.infer<typeof SkillContextDocs>;
