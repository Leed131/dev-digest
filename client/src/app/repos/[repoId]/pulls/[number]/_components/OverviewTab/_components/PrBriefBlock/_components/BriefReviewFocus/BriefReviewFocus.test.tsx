/* BriefReviewFocus — `file:line — reason` rows that open the diff at the line. */
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReviewFocusItem } from "@devdigest/shared";
import brief from "../../../../../../../../../../../../messages/en/brief.json";
import { BriefReviewFocus } from "./BriefReviewFocus";

afterEach(cleanup);

const items: ReviewFocusItem[] = [
  { file: "src/config.ts", line: 12, reason: "live key committed in plaintext" },
  { file: "src/server.ts", line: 88, reason: "caller of the changed function" },
];
const prPaths = new Set(["src/config.ts"]);

function renderFocus(onOpenFile = vi.fn(), list = items) {
  render(
    <NextIntlClientProvider locale="en" messages={{ brief }}>
      <BriefReviewFocus items={list} prPaths={prPaths} repoFullName="acme/app" headSha="abc123" onOpenFile={onOpenFile} />
    </NextIntlClientProvider>,
  );
  return onOpenFile;
}

describe("BriefReviewFocus", () => {
  it("AC-9: renders the title, the count badge and one row per item with its reason", () => {
    renderFocus();
    expect(screen.getByText(/Review focus — read these first/)).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("src/config.ts:12")).toBeInTheDocument();
    expect(screen.getByText(/live key committed in plaintext/)).toBeInTheDocument();
  });

  it("AC-9: clicking a row calls onOpenFile(file, line)", () => {
    const onOpenFile = renderFocus();
    fireEvent.click(screen.getByRole("button", { name: "Open src/config.ts line 12 in Files changed" }));
    expect(onOpenFile).toHaveBeenCalledWith("src/config.ts", 12);
  });

  it("AC-35: a file outside the diff shows the notice with a head-SHA GitHub link and does not navigate", () => {
    const onOpenFile = renderFocus();
    fireEvent.click(screen.getByText("src/server.ts:88"));
    expect(onOpenFile).not.toHaveBeenCalled();
    expect(screen.getByText("File not in this PR's diff")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open on GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/acme/app/blob/abc123/src/server.ts#L88",
    );
  });

  it("AC-38: the row link is a native button, so Enter and Space activate it", () => {
    renderFocus();
    const b = screen.getByRole("button", { name: /src\/config.ts line 12/ });
    expect(b.tagName).toBe("BUTTON");
    b.focus();
    expect(document.activeElement).toBe(b);
  });

  it("AC-42: a long path keeps its full text in the DOM and in the title", () => {
    const long = `src/${"deep/".repeat(30)}file.ts`;
    renderFocus(vi.fn(), [{ file: long, line: 5, reason: "r" }]);
    expect(screen.getByText(`${long}:5`)).toHaveAttribute("title", `${long}:5`);
  });

  it("renders nothing without items", () => {
    renderFocus(vi.fn(), []);
    expect(screen.queryByTestId("brief-focus")).not.toBeInTheDocument();
  });
});
