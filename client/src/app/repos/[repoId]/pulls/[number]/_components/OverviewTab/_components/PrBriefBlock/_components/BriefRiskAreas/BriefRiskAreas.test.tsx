/* BriefRiskAreas — expandable rows, severity icon + text, file chips. */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Risk } from "@devdigest/shared";
import brief from "../../../../../../../../../../../../messages/en/brief.json";
import { BriefRiskAreas } from "./BriefRiskAreas";

afterEach(cleanup);

const risks: Risk[] = [
  {
    kind: "security",
    title: "Auth surface touched",
    explanation: "The middleware now trusts a header.",
    severity: "high",
    file_refs: [{ file: "src/middleware/ratelimit.ts", start_line: 12, end_line: 18 }],
  },
  {
    kind: "dependency",
    title: "Caller outside the PR",
    explanation: "A caller in a file this PR does not change.",
    severity: "low",
    file_refs: [{ file: "src/server.ts", start_line: 88 }],
  },
];
const prPaths = new Set(["src/middleware/ratelimit.ts"]);

function renderRisks(onOpenFile = vi.fn(), items = risks) {
  render(
    <NextIntlClientProvider locale="en" messages={{ brief }}>
      <BriefRiskAreas risks={items} prPaths={prPaths} repoFullName="acme/app" headSha="abc123" onOpenFile={onOpenFile} />
    </NextIntlClientProvider>,
  );
  return onOpenFile;
}

describe("BriefRiskAreas", () => {
  it("AC-33: shows severity as text next to the title and the file:range chip", () => {
    renderRisks();
    const row = screen.getAllByTestId("brief-risk")[0]!;
    expect(within(row).getByText("High")).toBeInTheDocument();
    expect(within(row).getByText("Auth surface touched")).toBeInTheDocument();
    expect(within(row).getByText("src/middleware/ratelimit.ts:12-18")).toBeInTheDocument();
  });

  it("AC-34: the row is a button with aria-expanded; the explanation shows on expand", () => {
    renderRisks();
    const toggle = screen.getAllByRole("button", { name: /Auth surface touched/ })[0]!;
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("The middleware now trusts a header.")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("The middleware now trusts a header.")).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("AC-35: a file chip in the diff calls onOpenFile(path, start_line)", () => {
    const onOpenFile = renderRisks();
    fireEvent.click(screen.getByText("src/middleware/ratelimit.ts:12-18"));
    expect(onOpenFile).toHaveBeenCalledWith("src/middleware/ratelimit.ts", 12);
  });

  it("AC-35: a file not in the diff does not navigate; a GitHub link pinned to the head SHA appears", () => {
    const onOpenFile = renderRisks();
    fireEvent.click(screen.getByText("src/server.ts:88"));
    expect(onOpenFile).not.toHaveBeenCalled();
    expect(screen.getByText("File not in this PR's diff")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Open on GitHub" });
    expect(link).toHaveAttribute("href", "https://github.com/acme/app/blob/abc123/src/server.ts#L88");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("AC-38: controls are native buttons (focusable, Enter/Space activate them)", () => {
    renderRisks();
    for (const b of screen.getAllByRole("button")) {
      expect(b.tagName).toBe("BUTTON");
      expect(b).toHaveAttribute("type", "button");
      expect(b).not.toHaveAttribute("tabindex", "-1");
    }
  });

  it("AC-42: a long path keeps its full text in the DOM and in the title", () => {
    const long = `src/${"very-long-directory-name/".repeat(8)}file.ts`;
    renderRisks(vi.fn(), [{ ...risks[0]!, file_refs: [{ file: long, start_line: 3 }] }]);
    const chip = screen.getByText(`${long}:3`);
    expect(chip).toHaveAttribute("title", `${long}:3`);
  });

  it("shows an empty message when there are no risks", () => {
    renderRisks(vi.fn(), []);
    expect(screen.getByText("No notable risks flagged.")).toBeInTheDocument();
  });
});
