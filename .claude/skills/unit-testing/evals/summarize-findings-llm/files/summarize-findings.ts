import type { LLMProvider } from "./llm-provider";

export type Severity = "CRITICAL" | "WARNING" | "SUGGESTION";

export interface Finding {
  file: string;
  line: number;
  severity: Severity;
  message: string;
}

export interface FindingsSummary {
  findings: Finding[];
  counts: Record<Severity, number>;
  generatedAt: string;
}

const SEVERITIES: Severity[] = ["CRITICAL", "WARNING", "SUGGESTION"];

export async function summarizeFindings(provider: LLMProvider, diff: string): Promise<FindingsSummary> {
  const raw = await provider.complete(`Review this diff and answer with a JSON array of findings:\n${diff}`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("LLM returned invalid JSON");
  }
  if (!Array.isArray(parsed)) throw new Error("LLM output is not an array");

  const findings = parsed.filter(
    (f): f is Finding =>
      typeof f?.file === "string" &&
      typeof f?.line === "number" &&
      SEVERITIES.includes(f?.severity) &&
      typeof f?.message === "string",
  );

  const counts = { CRITICAL: 0, WARNING: 0, SUGGESTION: 0 };
  for (const f of findings) counts[f.severity] += 1;

  return { findings, counts, generatedAt: new Date().toISOString() };
}
