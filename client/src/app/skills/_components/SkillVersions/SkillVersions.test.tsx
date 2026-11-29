import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Skill, SkillVersion } from "@devdigest/shared";
import messages from "../../../../../messages/en/skills.json";
import { ToastProvider } from "../../../../lib/toast";

const restoreMutate = vi.fn();
const VERSIONS: SkillVersion[] = [
  { version: 3, body: "# Rule\nnew line\nkeep", created_at: "2026-11-29T10:00:00Z", current: true },
  { version: 2, body: "# Rule\nmid line\nkeep", created_at: "2026-11-29T09:00:00Z", current: false },
  { version: 1, body: "# Rule\nold line\nkeep", created_at: "2026-11-29T08:00:00Z", current: false },
];
vi.mock("../../../../lib/hooks/skills", () => ({
  useSkillVersions: () => ({ data: VERSIONS, isLoading: false, isError: false }),
  useRestoreSkillVersion: () => ({ mutate: restoreMutate, isPending: false }),
}));

import { SkillVersions } from "./SkillVersions";

const SKILL = { id: "s1", name: "rule", version: 3 } as Skill;

const renderTab = () =>
  render(
    <NextIntlClientProvider locale="en" messages={{ skills: messages }}>
      <ToastProvider>
        <SkillVersions skill={SKILL} />
      </ToastProvider>
    </NextIntlClientProvider>,
  );

beforeEach(() => restoreMutate.mockReset());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("SkillVersions", () => {
  it("lists every version newest first, the current one marked and without Restore", () => {
    renderTab();
    expect(screen.getByText("Version history")).toBeInTheDocument();
    expect(screen.getByText("3 versions")).toBeInTheDocument();
    const current = screen.getByTestId("skill-version-3");
    expect(within(current).getByText("Current")).toBeInTheDocument();
    expect(within(current).queryByRole("button", { name: "Restore v3" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restore v1" })).toBeInTheDocument();
  });

  it("Diff on an old version shows its changes against the current body", () => {
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Diff v1" }));
    const diff = screen.getByTestId("skill-version-diff-1");
    expect(diff.textContent).toContain("v1 → v3 (current)");
    expect(diff.textContent).toContain("- old line");
    expect(diff.textContent).toContain("+ new line");
  });

  it("Diff on the current version compares with the previous one", () => {
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Diff v3" }));
    expect(screen.getByTestId("skill-version-diff-3").textContent).toContain("v2 → v3");
  });

  it("Restore asks first, then restores that version", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Restore v1" }));
    expect(restoreMutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Restore v1" }));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(restoreMutate.mock.calls[0]![0]).toBe(1);
  });
});
