import { z } from 'zod';

/**
 * What the single onboarding LLM call returns. Prose, reasons, a pick/order of
 * command candidates, and first tasks only. There is deliberately NO diagram,
 * file list or structure key: those are deterministic (AC-12). Every path and
 * command in the output is re-verified against the facts (AC-13, AC-17).
 */
export const OnboardingLlmOutput = z.object({
  /** Architecture overview prose (Markdown, no diagram). */
  architecture: z.string().min(1),
  /** One-line reasons for files from the CRITICAL PATH CANDIDATES list. */
  critical_paths: z.array(z.object({ path: z.string(), reason: z.string() })).max(20),
  /** Commands picked (exact copy) from COMMAND CANDIDATES, in run order. */
  run_locally: z.array(z.object({ command: z.string(), note: z.string() })).max(20),
  /** One-line "why read this" for files from the READING PATH CANDIDATES list. */
  reading_path: z.array(z.object({ path: z.string(), why: z.string() })).max(20),
  /** Concrete first tasks for a new contributor. */
  first_tasks: z
    .array(z.object({ title: z.string(), detail: z.string(), paths: z.array(z.string()).max(8) }))
    .max(8),
});
export type OnboardingLlmOutput = z.infer<typeof OnboardingLlmOutput>;
