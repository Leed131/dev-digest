import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Agent } from "@devdigest/shared";
import messages from "../../../../../../../../messages/en/agents.json";
import { ToastProvider } from "../../../../../../../lib/toast";

const mutate = vi.fn();
vi.mock("../../../../../../../lib/hooks/agents", () => ({
  useUpdateAgent: () => ({ mutate, isPending: false, isSuccess: false, data: undefined }),
  useProviderModels: () => ({ data: [{ id: "gpt-4.1", provider: "openai" }] }),
}));

import { AgentEditor } from "../../AgentEditor";

const AGENT_A: Agent = {
  id: "ag1",
  name: "Security Reviewer",
  description: "Flags secrets and injection",
  provider: "openai",
  model: "gpt-4.1",
  system_prompt: "You are a security reviewer.",
  output_schema: null,
  strategy: "single-pass",
  ci_fail_on: "critical",
  repo_intel: true,
  enabled: true,
  version: 3,
};

const AGENT_B: Agent = {
  ...AGENT_A,
  id: "ag2",
  name: "Test Quality Reviewer",
  description: "Checks test coverage",
  system_prompt: "You review tests.",
  enabled: false,
  version: 1,
};

// Render through AgentEditor: it owns the `key={agent.id}` that resets the draft.
function ui(agent: Agent) {
  return (
    <NextIntlClientProvider locale="en" messages={{ agents: messages }}>
      <ToastProvider>
        <AgentEditor agent={agent} tab="config" onTab={() => {}} />
      </ToastProvider>
    </NextIntlClientProvider>
  );
}

beforeEach(() => mutate.mockReset());
afterEach(cleanup);

describe("Agent editor → Config tab", () => {
  it("shows the agent's saved values", () => {
    render(ui(AGENT_A));
    expect(screen.getByDisplayValue("Security Reviewer")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Flags secrets and injection")).toBeInTheDocument();
    expect(screen.getByDisplayValue("You are a security reviewer.")).toBeInTheDocument();
  });

  it("save sends the edited draft as the agent patch", () => {
    render(ui(AGENT_A));
    fireEvent.change(screen.getByDisplayValue("Security Reviewer"), { target: { value: "Sec Reviewer v2" } });
    fireEvent.change(screen.getByDisplayValue("You are a security reviewer."), {
      target: { value: "Be strict." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save agent" }));

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0]![0]).toEqual({
      id: "ag1",
      patch: {
        name: "Sec Reviewer v2",
        description: "Flags secrets and injection",
        provider: "openai",
        model: "gpt-4.1",
        system_prompt: "Be strict.",
        strategy: "single-pass",
        ci_fail_on: "critical",
        repo_intel: true,
        enabled: true,
      },
    });
  });

  it("switching agent drops unsaved edits and shows the new agent's values", () => {
    const { rerender } = render(ui(AGENT_A));
    fireEvent.change(screen.getByDisplayValue("Security Reviewer"), { target: { value: "unsaved edit" } });
    expect(screen.getByDisplayValue("unsaved edit")).toBeInTheDocument();

    rerender(ui(AGENT_B));
    expect(screen.queryByDisplayValue("unsaved edit")).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("Test Quality Reviewer")).toBeInTheDocument();
    expect(screen.getByDisplayValue("You review tests.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save agent" }));
    expect(mutate.mock.calls[0]![0]).toMatchObject({
      id: "ag2",
      patch: { name: "Test Quality Reviewer", enabled: false },
    });
  });

  it("keeps the draft when the same agent re-renders with a new version (after a save)", () => {
    const { rerender } = render(ui(AGENT_A));
    fireEvent.change(screen.getByDisplayValue("Security Reviewer"), { target: { value: "Renamed" } });
    rerender(ui({ ...AGENT_A, name: "Renamed", version: 4 }));
    expect(screen.getByDisplayValue("Renamed")).toBeInTheDocument();
  });
});
