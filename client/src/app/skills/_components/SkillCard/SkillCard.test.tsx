import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Skill } from "@devdigest/shared";
import messages from "../../../../../messages/en/skills.json";
import { SkillCard } from "./SkillCard";

afterEach(cleanup);

const SKILL: Skill = {
  id: "s1",
  name: "api-contract-rules",
  description: "Use on every PR that touches routes.",
  type: "convention",
  source: "manual",
  body: "# Rules",
  enabled: true,
  version: 1,
  agents_count: 2,
};

const renderCard = (skill: Skill, onToggle = vi.fn()) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ skills: messages }}>
      <SkillCard skill={skill} onToggle={onToggle} />
    </NextIntlClientProvider>,
  );

describe("SkillCard", () => {
  it("renders name, description, type, source and usage", () => {
    renderCard(SKILL);
    expect(screen.getByText("api-contract-rules")).toBeInTheDocument();
    expect(screen.getByText("Use on every PR that touches routes.")).toBeInTheDocument();
    expect(screen.getByText("convention")).toBeInTheDocument();
    expect(screen.getByText("Manual")).toBeInTheDocument();
    expect(screen.getByText("2 agents")).toBeInTheDocument();
  });

  it("marks a disabled imported skill as needing vetting", () => {
    renderCard({ ...SKILL, source: "imported", enabled: false, agents_count: 0 });
    expect(screen.getByText("Imported")).toBeInTheDocument();
    expect(screen.getByText("needs vetting")).toBeInTheDocument();
    expect(screen.getByText("not attached")).toBeInTheDocument();
  });

  it("shows Extracted without a vetting mark for a skill extracted from the repo", () => {
    renderCard({ ...SKILL, source: "extracted", enabled: false });
    expect(screen.getByText("Extracted")).toBeInTheDocument();
    expect(screen.queryByText(/needs vetting/i)).not.toBeInTheDocument();
  });

  it("the toggle flips enabled", () => {
    const onToggle = vi.fn();
    renderCard(SKILL, onToggle);
    fireEvent.click(screen.getByRole("switch", { name: "Enable skill api-contract-rules" }));
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it("is keyboard-selectable and the toggle does not select the card", () => {
    const onClick = vi.fn();
    const onToggle = vi.fn();
    render(
      <NextIntlClientProvider locale="en" messages={{ skills: messages }}>
        <SkillCard skill={SKILL} onClick={onClick} onToggle={onToggle} />
      </NextIntlClientProvider>,
    );
    const card = screen.getByTestId("skill-card-api-contract-rules");
    expect(card).toHaveAttribute("role", "button");
    fireEvent.keyDown(card, { key: "Enter" });
    expect(onClick).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("switch"));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
