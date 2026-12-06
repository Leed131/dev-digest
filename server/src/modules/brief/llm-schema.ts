import { z } from 'zod';

/**
 * What the single brief LLM call returns. Deliberately lenient (no caps, no
 * `min`, nullable instead of optional lines) so strict provider schemas accept
 * it; caps and path grounding are enforced by code (`groundBrief`). The facts
 * (intent, blast, missing list) are NOT model output: the service attaches them.
 */
export const BriefLlmRef = z.object({
  file: z.string(),
  start_line: z.number().int().nullable(),
  end_line: z.number().int().nullable(),
});
export type BriefLlmRef = z.infer<typeof BriefLlmRef>;

export const BriefLlmOutput = z.object({
  /** What the PR does and why, 1-3 sentences. */
  summary: z.string(),
  risks: z.array(
    z.object({
      kind: z.string(),
      title: z.string(),
      explanation: z.string(),
      severity: z.enum(['high', 'medium', 'low']),
      file_refs: z.array(BriefLlmRef),
    }),
  ),
  review_focus: z.array(z.object({ file: z.string(), line: z.number().int(), reason: z.string() })),
});
export type BriefLlmOutput = z.infer<typeof BriefLlmOutput>;
