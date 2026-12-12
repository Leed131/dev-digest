/* modals.test.tsx — EvalCaseModal (draft confirm, JSON validation) and
   CompareRunsModal (prompt diff, Promote). Hooks are mocked; no network. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import React from "react";
import type { EvalCaseDraft, EvalRunDetail } from "@devdigest/shared";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, p?: Record<string, unknown>) =>
    p && "v" in p ? `${key}:${p.v}` : key,
}));

const createMock = vi.fn();
const updateMock = vi.fn();
const runMock = vi.fn();
const promoteMock = vi.fn();
const runs: Record<string, EvalRunDetail> = {};

vi.mock("@/lib/hooks/evals", () => ({
  useCreateEvalCase: () => ({ mutateAsync: createMock, isPending: false }),
  useUpdateEvalCase: () => ({ mutateAsync: updateMock, isPending: false }),
  useStartEvalRun: () => ({ mutate: runMock, isPending: false }),
  usePromoteEvalRun: () => ({ mutateAsync: promoteMock, isPending: false }),
  useEvalRun: (id: string) => ({ data: runs[id] }),
}));

const successMock = vi.fn();
vi.mock("@/lib/contexts/toast", () => ({ notify: { success: (...a: unknown[]) => successMock(...a), error: vi.fn() } }));

import { EvalCaseModal } from "../EvalCaseModal/EvalCaseModal";
import { CompareRunsModal } from "../CompareRunsModal/CompareRunsModal";

const DIFF = "diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,1 +1,2 @@\n x\n+y\n";

function draft(status: "active" | "draft"): EvalCaseDraft {
  return {
    agent_id: "agent-1",
    agent_name: "Security Reviewer",
    existing_case_id: null,
    source: { finding_id: "f-1", review_id: "r-1", pr_number: 482, finding_state: status === "draft" ? "dismissed" : "accepted" },
    case: {
      name: "stripe-key",
      input_diff: DIFF,
      status,
      source_finding_id: "f-1",
      expectations: [
        status === "draft"
          ? { kind: "must_not_flag", file: "src/a.ts", start_line: 2, end_line: 2 }
          : { kind: "must_find", file: "src/a.ts", start_line: 2, end_line: 2, severity: "CRITICAL" },
      ],
    },
  };
}

function detail(id: string, version: number, prompt: string, recall: number, startedAt: string): EvalRunDetail {
  return {
    id,
    agent_id: "agent-1",
    agent_name: "Security Reviewer",
    scope: "suite",
    status: "succeeded",
    started_at: startedAt,
    finished_at: startedAt,
    dataset_version: "abcd1234",
    prompt_version: version,
    provider: "openrouter",
    model: "m",
    metrics: { recall, precision: 1, grounding_pass_rate: 1, invalid_citations: 0, cases_passed: 1, cases_total: 2 },
    cost_usd: 0.01,
    tokens_in: 1,
    tokens_out: 1,
    duration_ms: 1,
    trials: 1,
    error: null,
    config: { provider: "openrouter", model: "m", system_prompt: prompt, strategy: "single-pass", prompt_version: version, skills: [] },
    cases_snapshot: [],
    results: [],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  createMock.mockResolvedValue({ id: "case-1" });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("EvalCaseModal", () => {
  it("confirming a dismissed-finding draft saves it as active (must_not_flag)", async () => {
    const onClose = vi.fn();
    render(<EvalCaseModal mode={{ kind: "draft", draft: draft("draft") }} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: /caseModal.confirm/ }));
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    const arg = createMock.mock.calls[0]![0];
    expect(arg.agentId).toBe("agent-1");
    expect(arg.body.status).toBe("active");
    expect(arg.body.source_finding_id).toBe("f-1");
    expect(arg.body.expectations[0].kind).toBe("must_not_flag");
    expect(onClose).toHaveBeenCalled();
  });

  it("disables Save while the expected output is invalid JSON (preview before save)", () => {
    render(<EvalCaseModal mode={{ kind: "draft", draft: draft("active") }} onClose={vi.fn()} />);
    const save = screen.getByRole("button", { name: /caseModal.save/ });
    expect(save).not.toBeDisabled();
    fireEvent.change(screen.getByLabelText("caseModal.expected"), { target: { value: "[{" } });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("shows the finding diff read-only", () => {
    render(<EvalCaseModal mode={{ kind: "draft", draft: draft("active") }} onClose={vi.fn()} />);
    expect(screen.getByTestId("eval-case-diff").textContent).toContain("+y");
    expect(screen.queryByLabelText("caseModal.tabs.diff")).toBeNull();
  });
});

describe("CompareRunsModal", () => {
  beforeEach(() => {
    runs.a = detail("a", 5, "Find secrets.", 0.5, "2026-12-10T10:00:00Z");
    runs.b = detail("b", 6, "Find secrets.\nFlag unused imports.", 0.75, "2026-12-10T11:00:00Z");
  });

  it("orders old → new, shows deltas and the added prompt line", () => {
    // pass newer first: the modal must still treat "a" as the old run
    render(<CompareRunsModal runIds={["b", "a"]} onClose={vi.fn()} />);
    expect(screen.getByText("Flag unused imports.")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /compare.promote:6/ })).toBeInTheDocument();
  });

  it("Promote asks for confirmation and promotes the newer run", async () => {
    promoteMock.mockResolvedValue({ version: 7 });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const onClose = vi.fn();
    render(<CompareRunsModal runIds={["a", "b"]} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: /compare.promote:6/ }));
    await waitFor(() => expect(promoteMock).toHaveBeenCalledWith("b"));
    expect(confirm).toHaveBeenCalled();
    expect(successMock).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("does nothing when the confirmation is cancelled", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<CompareRunsModal runIds={["a", "b"]} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /compare.promote:6/ }));
    expect(promoteMock).not.toHaveBeenCalled();
  });
});
