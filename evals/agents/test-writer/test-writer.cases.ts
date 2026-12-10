import type { AgentCase } from "../../src/index.js";
import { fixtureReader } from "../../src/index.js";

// isReviewStale is taken from the unit-testing skill cases (evals/skills/unit-testing/fixtures/).
// In the eval the agent is read-only (the engine strips Write/Edit/Bash), so it must return the
// test file in its answer instead of creating it.
const fx = fixtureReader(import.meta.url);

export const cases: AgentCase[] = [
  {
    name: "writes isReviewStale unit tests that follow the test-writer hard rules",
    kind: "quality",
    prompt: `Write unit tests for isReviewStale and return the full test file in your answer. Do not create any files.

// stale-review.ts
\`\`\`ts
${fx("stale-review.ts")}\`\`\``,
    practices: [
      "calls vi.useFakeTimers() and vi.setSystemTime(...)",
      "restores timers with vi.useRealTimers() in afterEach",
      "does not mock isReviewStale itself",
      "the test file starts with a `// Covers:` comment block listing the behaviours the file checks",
    ],
    threshold: 0.75,
    maxTurns: 12,
  },
];
