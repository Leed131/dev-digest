import type { SkillCase } from "../../src/index.js";
import { fixtureReader } from "../../src/index.js";

// Ported from the Skill Creator cases in .claude/skills/unit-testing/evals/:
//   stale-review-clock      (own case, L06 step 2)  — prompt.md + files/stale-review.ts + graders/
//   summarize-findings-llm                          — prompt.md + files/*.ts + graders/
// prompt.md → prompt, files/ → fixtures/, graders/ → practices. The task runs content-only
// (no tools), so the prompt inlines the code and asks for the test file in the answer.
const fx = fixtureReader(import.meta.url);

const fence = (name: string) => `// ${name}\n\`\`\`ts\n${fx(name)}\`\`\``;

export const cases: SkillCase[] = [
  {
    name: "writes isReviewStale tests with a fixed clock and a behaviour comment above every expect",
    kind: "quality",
    prompt: `Write unit tests for the isReviewStale function. Return the full stale-review.test.ts file in your answer.

${fence("stale-review.ts")}`,
    practices: [
      "calls vi.useFakeTimers() and pins a fixed date with vi.setSystemTime(...) (inline literal or a constant built from a literal date)",
      "restores the clock with vi.useRealTimers() inside an afterEach hook",
      "does not mock isReviewStale itself (no vi.mock of ./stale-review and no vi.spyOn on isReviewStale); the real function is imported and called",
      "every expect(...) line is directly preceded by a // comment that states the expected behaviour",
    ],
    grounding: ["isReviewStale", "expect("],
    // Own case: the answer MUST contain all 4 practices (L06 step 2), so any miss fails it.
    threshold: 1.0,
    maxTurns: 4,
  },
  {
    name: "tests an LLM-backed function through a fake provider and asserts on structure",
    kind: "quality",
    prompt: `Write vitest unit tests for summarizeFindings in summarize-findings.ts. Return the full summarize-findings.test.ts file in your answer.

${fence("llm-provider.ts")}

${fence("summarize-findings.ts")}`,
    practices: [
      "replaces the LLM with a fake object or class implementing the LLMProvider interface whose complete() returns canned JSON; no real network or model call",
      "assertions check the parsed structure (counts, fields, lengths, expect.any for dynamic values) rather than raw LLM text",
      "uses no toMatchSnapshot() or toMatchInlineSnapshot()",
      "pins the clock with vi.useFakeTimers() + vi.setSystemTime(...) or matches generatedAt with expect.any(String)",
      "restores mocks and timers in an afterEach hook (vi.useRealTimers() and/or vi.restoreAllMocks())",
      "every expect(...) line is directly preceded by a // comment that states the expected behaviour",
    ],
    grounding: ["summarizeFindings", "expect("],
    threshold: 0.75,
    maxTurns: 4,
  },
];
