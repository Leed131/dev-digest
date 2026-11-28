/**
 * DiffTab — "Files changed" tab: file count header, existing GitHub comments
 * hidden until toggled, and inline posting (a failed post raises a toast and
 * keeps the draft; a successful post reveals the comments).
 */
import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { PrFile, PrReviewComment } from "@devdigest/shared";
import prReview from "../../../../../../../../messages/en/prReview.json";
import shell from "../../../../../../../../messages/en/shell.json";
import { DiffTab } from "./DiffTab";

const comments: { data: PrReviewComment[] | undefined } = { data: undefined };
const mutateAsync = vi.fn();
vi.mock("@/lib/hooks/reviews", () => ({
  usePrComments: () => comments,
  useCreatePrComment: () => ({ mutateAsync, isPending: false }),
}));
const notifyError = vi.fn();
vi.mock("@/lib/toast", () => ({ notify: { error: (msg: string) => notifyError(msg) } }));

afterEach(cleanup);
beforeEach(() => {
  comments.data = undefined;
  mutateAsync.mockReset();
  notifyError.mockReset();
});

const files: PrFile[] = [
  {
    path: "src/config.ts",
    additions: 1,
    deletions: 0,
    patch: "@@ -1,1 +1,2 @@\n const a = 1;\n+const b = 2;",
  },
];

const comment: PrReviewComment = {
  id: 7,
  path: "src/config.ts",
  line: 2,
  original_line: 2,
  side: "RIGHT",
  body: "Why a new constant?",
  user: "octocat",
  created_at: "2026-11-27T10:00:00Z",
  html_url: "https://github.com/acme/api/pull/1#discussion_r7",
  in_reply_to_id: null,
  is_outdated: false,
};

function renderTab(canComment = true) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview, shell }}>
      <DiffTab prId="pr-1" filesCount={files.length} files={files} canComment={canComment} />
    </NextIntlClientProvider>,
  );
}

describe("DiffTab", () => {
  it("hides existing comments until the toggle is clicked", () => {
    comments.data = [comment];
    renderTab();

    expect(screen.getByText("Files changed · 1 files")).toBeInTheDocument();
    expect(screen.queryByText("Why a new constant?")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show comments (1)" }));
    expect(screen.getByText("Why a new constant?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hide comments (1)" }));
    expect(screen.queryByText("Why a new constant?")).not.toBeInTheDocument();
  });

  it("offers no comment toggle when the PR has no comments", () => {
    comments.data = [];
    renderTab();
    expect(screen.queryByRole("button", { name: /comments \(/ })).not.toBeInTheDocument();
  });

  it("posts an inline comment; a GitHub failure is toasted and the draft stays", async () => {
    mutateAsync.mockRejectedValueOnce(new Error("Validation Failed"));
    renderTab();

    fireEvent.mouseEnter(screen.getByText("const b = 2;").closest("div")!.parentElement!);
    fireEvent.click(screen.getByRole("button", { name: "Add a comment on this line" }));
    const box = screen.getByPlaceholderText("Leave a comment… (⌘/Ctrl+Enter to post)");
    fireEvent.change(box, { target: { value: "Rename this" } });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));

    await waitFor(() => expect(notifyError).toHaveBeenCalledWith("Validation Failed"));
    expect(mutateAsync).toHaveBeenCalledWith({ path: "src/config.ts", line: 2, side: "RIGHT", body: "Rename this" });
    expect(screen.getByDisplayValue("Rename this")).toBeInTheDocument();
  });

  it("does not offer inline commenting when commenting is off (closed PR)", () => {
    renderTab(false);
    fireEvent.mouseEnter(screen.getByText("const b = 2;").closest("div")!.parentElement!);
    expect(screen.queryByRole("button", { name: "Add a comment on this line" })).not.toBeInTheDocument();
  });
});
