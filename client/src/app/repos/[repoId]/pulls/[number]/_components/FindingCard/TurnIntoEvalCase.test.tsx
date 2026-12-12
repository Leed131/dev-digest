/* TurnIntoEvalCase.test.tsx — the FindingCard entry point of the Eval Pipeline:
   disabled until the finding is judged; opens the preview modal; an existing
   case routes to the agent's Evals tab instead of creating a duplicate. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import React from "react";
import type { FindingRecord } from "@devdigest/shared";

vi.mock("next-intl", () => ({ useTranslations: () => (k: string) => k }));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const previewMock = vi.fn();
vi.mock("@/lib/hooks/evals", () => ({
  useEvalCasePreview: () => ({ mutateAsync: previewMock, isPending: false }),
}));
vi.mock("@/lib/contexts/toast", () => ({ notify: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }));
vi.mock("@/components/eval", () => ({
  EvalCaseModal: ({ mode }: { mode: { draft: { case: { name: string } } } }) => (
    <div data-testid="case-modal">{mode.draft.case.name}</div>
  ),
}));

import { TurnIntoEvalCase } from "./TurnIntoEvalCase";

const BASE: FindingRecord = {
  id: "f1",
  severity: "CRITICAL",
  category: "security",
  title: "Hardcoded Stripe secret key",
  file: "src/config.ts",
  start_line: 12,
  end_line: 12,
  rationale: "r",
  suggestion: null,
  confidence: 0.9,
  kind: "finding",
  trifecta_components: null,
  evidence: null,
  review_id: "r1",
  accepted_at: null,
  dismissed_at: null,
};

const draft = (existing: string | null) => ({
  agent_id: "agent-1",
  agent_name: "Security Reviewer",
  existing_case_id: existing,
  source: { finding_id: "f1", finding_state: "accepted" },
  case: { name: "hardcoded-stripe-secret-key", input_diff: "d", expectations: [], status: "active" },
});

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("TurnIntoEvalCase", () => {
  it("is disabled until the finding is accepted or dismissed", () => {
    render(<TurnIntoEvalCase f={BASE} />);
    expect(screen.getByRole("button", { name: /finding.turnInto/ })).toBeDisabled();
  });

  it("opens the preview modal for an accepted finding (nothing saved yet)", async () => {
    previewMock.mockResolvedValue(draft(null));
    render(<TurnIntoEvalCase f={{ ...BASE, accepted_at: "2026-12-10T10:00:00Z" }} />);
    fireEvent.click(screen.getByRole("button", { name: /finding.turnInto/ }));
    await waitFor(() => expect(screen.getByTestId("case-modal")).toHaveTextContent("hardcoded-stripe-secret-key"));
    expect(previewMock).toHaveBeenCalledWith("f1");
  });

  it("routes to the agent's Evals tab when a case already exists", async () => {
    previewMock.mockResolvedValue(draft("case-9"));
    render(<TurnIntoEvalCase f={{ ...BASE, dismissed_at: "2026-12-10T10:00:00Z" }} />);
    fireEvent.click(screen.getByRole("button", { name: /finding.turnInto/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/agents/agent-1?tab=evals"));
    expect(screen.queryByTestId("case-modal")).toBeNull();
  });
});
