import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Agent, AgentSkillLink, Skill } from "@devdigest/shared";
import agentsMessages from "../../../../../../../../messages/en/agents.json";
import skillsMessages from "../../../../../../../../messages/en/skills.json";

const mutate = vi.fn();
const skill = (id: string, name: string, extra: Partial<Skill> = {}): Skill => ({
  id,
  name,
  description: "",
  type: "rubric",
  source: "manual",
  body: "b",
  enabled: true,
  version: 1,
  agents_count: 0,
  ...extra,
});
let SKILLS: Skill[] = [];
let LINKS: AgentSkillLink[] = [];

vi.mock("../../../../../../../lib/hooks/skills", () => ({
  useSkills: () => ({ data: SKILLS, isLoading: false }),
  useAgentSkillLinks: () => ({ data: LINKS, isLoading: false }),
  useSetAgentSkillLinks: () => ({ mutate, isPending: false }),
}));

import { SkillsTab } from "./SkillsTab";

const AGENT = { id: "ag1", name: "Test Quality Reviewer" } as Agent;

function renderTab() {
  return render(
    <NextIntlClientProvider locale="en" messages={{ agents: agentsMessages, skills: skillsMessages }}>
      <SkillsTab agent={AGENT} />
    </NextIntlClientProvider>,
  );
}

const rowNames = () =>
  screen.getAllByTestId(/^skill-row-/).map((r) => r.getAttribute("data-testid")!.replace("skill-row-", ""));

beforeEach(() => {
  mutate.mockReset();
  SKILLS = [
    skill("a", "alpha"),
    skill("b", "beta"),
    skill("c", "gamma", { enabled: false }),
    skill("d", "delta"),
  ];
  // linked: beta (on), gamma (on but globally disabled), alpha (off) — delta not linked
  LINKS = [
    { agent_id: "ag1", skill_id: "b", order: 0, enabled: true },
    { agent_id: "ag1", skill_id: "c", order: 1, enabled: true },
    { agent_id: "ag1", skill_id: "a", order: 2, enabled: false },
  ];
});
afterEach(cleanup);

describe("Agent editor → Skills tab", () => {
  it("lists linked skills in saved order, then the unlinked ones", () => {
    renderTab();
    expect(rowNames()).toEqual(["beta", "gamma", "alpha", "delta"]);
    expect(screen.getByRole("checkbox", { name: "beta" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("checkbox", { name: "alpha" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("checkbox", { name: "delta" })).toHaveAttribute("aria-checked", "false");
  });

  it("counts only skills that reach the prompt and marks globally disabled ones", () => {
    renderTab();
    expect(screen.getByText("1 of 4 enabled")).toBeInTheDocument();
    expect(within(screen.getByTestId("skill-row-gamma")).getByText("disabled globally")).toBeInTheDocument();
  });

  it("ticking a skill saves the whole ordered set", () => {
    renderTab();
    fireEvent.click(screen.getByRole("checkbox", { name: "delta" }));
    expect(mutate.mock.calls[0]![0]).toEqual([
      { skill_id: "b", enabled: true },
      { skill_id: "c", enabled: true },
      { skill_id: "a", enabled: false },
      { skill_id: "d", enabled: true },
    ]);
  });

  it("moving a skill up changes the prompt order", () => {
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Move alpha up" }));
    expect(rowNames()).toEqual(["beta", "alpha", "gamma", "delta"]);
    expect(mutate.mock.calls[0]![0].map((l: { skill_id: string }) => l.skill_id)).toEqual(["b", "a", "c", "d"]);
    expect(screen.getByRole("button", { name: "Move beta up" })).toBeDisabled();
  });

  it("filters rows by name", () => {
    renderTab();
    fireEvent.change(screen.getByPlaceholderText("Filter skills…"), { target: { value: "alp" } });
    expect(rowNames()).toEqual(["alpha"]);
    // reordering a filtered list is disabled (it would swap with hidden rows)
    expect(screen.getByRole("button", { name: "Move alpha up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move alpha down" })).toBeDisabled();
  });

  it("goes back to the saved order when saving fails", () => {
    mutate.mockImplementation((_links: unknown, opts?: { onError?: () => void }) => opts?.onError?.());
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Move alpha up" }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(rowNames()).toEqual(["beta", "gamma", "alpha", "delta"]);
  });
});
