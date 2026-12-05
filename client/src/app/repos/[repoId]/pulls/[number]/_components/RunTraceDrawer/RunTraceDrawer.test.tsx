import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { RunTrace } from "@devdigest/shared";
import messages from "../../../../../../../../messages/en/runs.json"; // apps/web/messages/en/runs.json

// Mock the trace hooks so the drawer renders without a query client / SSE.
const TRACE: RunTrace = {
  config: { agent: "Security", version: "1", provider: "openai", model: "gpt-4.1", pr: 482, source: "local" },
  stats: { duration_ms: 8200, tokens_in: 12000, tokens_out: 1500, findings: 2, grounding: "2/2 passed" },
  prompt_assembly: { system: "You are a reviewer.", skills: "### skill", memory: null, specs: null, user: "Review PR #482" },
  tool_calls: [{ tool: "review_file", args: "src/config.ts", meta: "single-pass", ms: 1200 }],
  raw_output: '{"verdict":"request_changes"}',
  memory_pulled: [{ pr: 471, text: "rate-limit public endpoints" }],
  specs_read: [],
  log: [
    { t: "00.10", kind: "info", msg: "Starting review with agent Security" },
    { t: "00.90", kind: "result", msg: "Citation grounding: 2/2 passed" },
  ],
};

vi.mock("../../../../../../../lib/hooks/trace", () => ({
  useRunTrace: () => ({ data: TRACE, isLoading: false }),
}));
vi.mock("../../../../../../../lib/hooks/reviews", () => ({
  useRunEvents: () => ({ events: [], running: false }),
}));

import RunTraceDrawer from "./RunTraceDrawer";

afterEach(() => {
  cleanup();
  TRACE.config.skills = undefined;
  TRACE.specs_read = [];
  TRACE.prompt_assembly.specs = null;
});

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ runs: messages }}>
      <div data-theme="dark">{ui}</div>
    </NextIntlClientProvider>,
  );
}

describe("A5 Run Trace drawer (smoke)", () => {
  it("renders the trace tabs and stats", () => {
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    expect(screen.getByText("Configuration")).toBeInTheDocument();
    expect(screen.getByText("Stats")).toBeInTheDocument();
    expect(screen.getByText("2/2 passed")).toBeInTheDocument();
    expect(screen.getByText("Tool calls")).toBeInTheDocument();
  });

  it("shows the run cost between Tokens and Findings, as in the design", () => {
    TRACE.stats.cost_usd = 0.0017;
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    const label = screen.getByText("COST");
    expect(label.nextElementSibling?.textContent).toBe("$0.0017");
    const labels = Array.from(label.parentElement!.parentElement!.children).map(
      (c) => c.firstElementChild?.textContent,
    );
    expect(labels).toEqual(["DURATION", "TOKENS", "COST", "FINDINGS"]);
    TRACE.stats.cost_usd = undefined;
  });

  it("shows a dash, not $0.00, when the run cost is unknown", () => {
    TRACE.stats.cost_usd = null;
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    expect(screen.getByText("COST").nextElementSibling?.textContent).toBe("—");
    TRACE.stats.cost_usd = undefined;
  });

  it("shows the loaded skills with tokens and a separate Skills prompt block", () => {
    TRACE.config.skills = [
      { id: "s1", name: "test-coverage-gaps", version: 2, tokens: 310 },
      { id: "s2", name: "test-isolation-and-flakiness", version: 1, tokens: 1200 },
    ];
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    expect(screen.getByText("Skills loaded")).toBeInTheDocument();
    const loaded = screen.getByTestId("trace-skills-loaded");
    expect(loaded.textContent).toContain("test-coverage-gaps · 310 tok");
    expect(loaded.textContent).toContain("test-isolation-and-flakiness · 1200 tok");
    fireEvent.click(screen.getByText("Prompt assembly"));
    const skillsLabel = screen.getByText("Skills (dynamic)");
    // the Skills block shows the server-counted total, like "~437 tok" in the design
    expect(skillsLabel.nextElementSibling?.textContent).toBe("~1510 tok");
  });

  it("shows 'none' for skills on a run without skills (or an old trace)", () => {
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    expect(screen.getByTestId("trace-skills-loaded").textContent).toBe("none");
  });

  it("switches to the live log tab", () => {
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    fireEvent.click(screen.getByText("log"));
    // LiveLogStream renders its filter input
    expect(screen.getByPlaceholderText("Filter log…")).toBeInTheDocument();
  });

  it("shows Specs read with path, tokens and a status chip for truncated or unavailable documents", () => {
    TRACE.specs_read = [
      { path: "specs/security-baseline.md", tokens: 320, status: "read", source: "agent" },
      { path: "docs/big.md", tokens: 4000, status: "truncated", source: "agent" },
      { path: "specs/gone.md", tokens: 0, status: "unavailable", source: "skill", skill: "pr-quality-rubric" },
      { path: "docs/late.md", tokens: 900, status: "omitted", source: "agent" },
    ];
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    expect(screen.getByText("Specs read")).toBeInTheDocument();
    const ok = screen.getByTestId("trace-spec-specs/security-baseline.md");
    expect(ok.textContent).toBe("specs/security-baseline.md · 320 tok");
    expect(screen.getByTestId("trace-spec-docs/big.md").textContent).toContain("truncated");
    const gone = screen.getByTestId("trace-spec-specs/gone.md");
    expect(gone.textContent).toContain("unavailable");
    expect(gone.textContent).toContain("via pr-quality-rubric");
    expect(screen.getByTestId("trace-spec-docs/late.md").textContent).toContain("omitted (cap)");
  });

  it("shows the Project context block between Skills and the Repo skeleton with the token total of the documents in the prompt", () => {
    TRACE.prompt_assembly.specs = "## Project context";
    TRACE.prompt_assembly.repo_map = "## Repo skeleton";
    TRACE.specs_read = [
      { path: "specs/a.md", tokens: 320, status: "read", source: "agent" },
      { path: "docs/b.md", tokens: 4000, status: "truncated", source: "agent" },
      { path: "docs/c.md", tokens: 900, status: "omitted", source: "agent" },
    ];
    renderWithIntl(<RunTraceDrawer runId="r1" agentName="Security" prNumber={482} onClose={() => {}} />);
    fireEvent.click(screen.getByText("Prompt assembly"));
    const specs = screen.getByText("Project context — attached specs (untrusted)");
    expect(specs.nextElementSibling?.textContent).toBe("~4320 tok");
    const labels = screen.getAllByTestId("prompt-block-tokens").map((n) => n.previousElementSibling?.textContent);
    expect(labels.indexOf("Project context — attached specs (untrusted)")).toBe(
      labels.indexOf("Skills (dynamic)") + 1,
    );
    expect(labels.indexOf("Repo skeleton — repo-intel (dynamic)")).toBeGreaterThan(
      labels.indexOf("Project context — attached specs (untrusted)"),
    );
    TRACE.prompt_assembly.repo_map = undefined;
  });
});
