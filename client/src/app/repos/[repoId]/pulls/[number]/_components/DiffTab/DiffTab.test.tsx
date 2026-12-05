/**
 * DiffTab — "Files changed" tab: reviewer-ordered header, existing GitHub comments
 * hidden until toggled, and inline posting (a failed post raises a toast and
 * keeps the draft; a successful post reveals the comments).
 */
import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { FindingRecord, PrFile, PrReviewComment, ReviewRecord, SmartDiff } from "@devdigest/shared";
import prReview from "../../../../../../../../messages/en/prReview.json";
import shell from "../../../../../../../../messages/en/shell.json";
import { DiffTab } from "./DiffTab";

const comments: { data: PrReviewComment[] | undefined } = { data: undefined };
const mutateAsync = vi.fn();
const smart: { data: SmartDiff | undefined } = { data: undefined };
const mutate = vi.fn();
vi.mock("@/lib/hooks/reviews", () => ({
  usePrComments: () => comments,
  useCreatePrComment: () => ({ mutateAsync, isPending: false }),
  useSmartDiff: () => smart,
  useFindingAction: () => ({ mutate, isPending: false }),
}));
const notifyError = vi.fn();
vi.mock("@/lib/toast", () => ({ notify: { error: (msg: string) => notifyError(msg) } }));

afterEach(cleanup);
beforeEach(() => {
  comments.data = undefined;
  smart.data = undefined;
  mutate.mockReset();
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

/** File cards start collapsed unless they have an active finding: open one. */
const expandFile = (path: string) => fireEvent.click(screen.getByText(path));

function renderTab(canComment = true, tabFiles: PrFile[] = files, reviews?: ReviewRecord[]) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview, shell }}>
      <DiffTab
        prId="pr-1"
        files={tabFiles}
        reviews={reviews}
        canComment={canComment}
      />
    </NextIntlClientProvider>,
  );
}

describe("DiffTab", () => {
  it("hides existing comments until the toggle is clicked", () => {
    comments.data = [comment];
    renderTab();
    expandFile("src/config.ts");

    // One header, as in the design: no separate "Files changed · N files" label.
    expect(screen.getByText("Reviewer-ordered diff")).toBeInTheDocument();
    expect(screen.queryByText(/Files changed ·/)).not.toBeInTheDocument();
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
    expandFile("src/config.ts");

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
    expandFile("src/config.ts");
    fireEvent.mouseEnter(screen.getByText("const b = 2;").closest("div")!.parentElement!);
    expect(screen.queryByRole("button", { name: "Add a comment on this line" })).not.toBeInTheDocument();
  });
});

// ---- Smart Diff: role groups + inline findings ----
const patch = "@@ -1,1 +1,3 @@\n const a = 1;\n+const b = 2;\n+const c = 3;";
const mk = (path: string, additions = 2): PrFile => ({ path, additions, deletions: 0, patch });
const smartFiles: PrFile[] = [
  mk("pnpm-lock.yaml"),
  mk("README.md"),
  mk("src/index.ts"),
  mk("src/engine.test.ts"),
  mk("src/engine.ts"),
];
const entry = (path: string) => ({ path, additions: 2, deletions: 0, finding_lines: [] as number[] });
const smartResponse: SmartDiff = {
  groups: [
    { role: "core", files: [entry("src/engine.ts")] },
    { role: "tests", files: [entry("src/engine.test.ts")] },
    { role: "wiring", files: [entry("src/index.ts")] },
    { role: "docs", files: [entry("README.md")] },
    { role: "boilerplate", files: [entry("pnpm-lock.yaml")] },
  ],
  split_suggestion: { too_big: false, total_lines: 10, proposed_splits: [] },
};
const finding = (over: Partial<FindingRecord> = {}): FindingRecord => ({
  id: "f1",
  severity: "CRITICAL",
  category: "bug",
  title: "Hardcoded secret",
  file: "src/engine.ts",
  start_line: 2,
  end_line: 2,
  rationale: "The key must not be committed.",
  suggestion: "Read it from the environment.",
  confidence: 0.9,
  review_id: "r1",
  accepted_at: null,
  dismissed_at: null,
  ...over,
});
const reviewOf = (findings: FindingRecord[]): ReviewRecord => ({
  id: "r1",
  pr_id: "pr-1",
  agent_id: "a1",
  run_id: "run-1",
  kind: "review",
  verdict: null,
  summary: null,
  score: null,
  model: null,
  created_at: "2026-11-29T10:00:00Z",
  findings,
});
const groupOrder = () =>
  Array.from(document.querySelectorAll('[data-testid^="group-"]'))
    .map((el) => el.getAttribute("data-testid"))
    .filter((id) => id !== "group-finding-count");

describe("DiffTab smart diff", () => {
  beforeEach(() => {
    smart.data = smartResponse;
  });

  it("renders the five groups in role order with file counts; docs and boilerplate start collapsed", () => {
    renderTab(true, smartFiles);
    expect(groupOrder()).toEqual(["group-core", "group-tests", "group-wiring", "group-docs", "group-boilerplate"]);
    expect(screen.getByText("Core logic")).toBeInTheDocument();
    expect(screen.getAllByText("1 file")).toHaveLength(5);
    expect(screen.getByText("src/engine.ts")).toBeInTheDocument();
    expect(screen.queryByText("README.md")).not.toBeInTheDocument();
    expect(screen.queryByText("pnpm-lock.yaml")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Boilerplate/ }));
    expect(screen.getByText("pnpm-lock.yaml")).toBeInTheDocument();
  });

  it("shows the totals header and the 'review not run yet' empty state without counters", () => {
    renderTab(true, smartFiles, []);
    expect(screen.getByText(/5 files ·/)).toBeInTheDocument();
    expect(screen.getByText(/Review not run yet/)).toBeInTheDocument();
    expect(screen.queryByTestId("group-finding-count")).not.toBeInTheDocument();
  });

  it("shows the group counter, the file dot and the card under the right line with a blocker label", () => {
    renderTab(true, smartFiles, [reviewOf([finding()])]);
    expect(screen.queryByText(/Review not run yet/)).not.toBeInTheDocument();
    expect(screen.getByTestId("group-finding-count")).toHaveTextContent("● 1");
    expect(screen.getAllByTestId("file-findings-dot")).toHaveLength(1);
    expect(screen.getByText("Hardcoded secret")).toBeInTheDocument();
    expect(screen.getByText("The key must not be committed.")).toBeInTheDocument();
    expect(screen.getByText("blocker")).toBeInTheDocument();
    const row = within(screen.getByTestId("group-core")).getByText("const b = 2;").closest("[data-severity]");
    expect(row).toHaveAttribute("data-severity", "CRITICAL");
    // card sits right after the finding's line, before the next line
    const next = row!.nextElementSibling as HTMLElement;
    expect(next).toHaveTextContent("Hardcoded secret");
  });

  it("puts a finding whose line is not in the patch into an 'outside the diff' block", () => {
    renderTab(true, smartFiles, [reviewOf([finding({ start_line: 99, end_line: 99 })])]);
    const block = screen.getByTestId("findings-outside-diff");
    expect(block).toHaveTextContent("1 finding outside the diff");
    expect(block).toHaveTextContent("Hardcoded secret");
    expect(screen.queryByText("blocker")).not.toBeInTheDocument();
  });

  it("hides findings with the shared toggle", () => {
    renderTab(true, smartFiles, [reviewOf([finding()])]);
    fireEvent.click(screen.getByRole("button", { name: "Hide comments & findings (1)" }));
    expect(screen.queryByText("Hardcoded secret")).not.toBeInTheDocument();
    expect(screen.queryByText("blocker")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show comments & findings (1)" }));
    expect(screen.getByText("Hardcoded secret")).toBeInTheDocument();
  });

  it("Accept calls the finding action with the finding id and PR id", () => {
    renderTab(true, smartFiles, [reviewOf([finding()])]);
    fireEvent.click(screen.getByRole("button", { name: /Accept/ }));
    expect(mutate).toHaveBeenCalledWith({ findingId: "f1", action: "accept", prId: "pr-1" });
  });

  it("Dismiss calls the finding action with action 'dismiss'", () => {
    renderTab(true, smartFiles, [reviewOf([finding()])]);
    fireEvent.click(screen.getByRole("button", { name: /Dismiss/ }));
    expect(mutate).toHaveBeenCalledWith({ findingId: "f1", action: "dismiss", prId: "pr-1" });
  });

  it("clicking the finding card header collapses it", () => {
    renderTab(true, smartFiles, [reviewOf([finding()])]);
    expect(screen.getByText("The key must not be committed.")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Hardcoded secret"));
    expect(screen.queryByText("The key must not be committed.")).not.toBeInTheDocument();
  });

  it("group headers are sticky", () => {
    renderTab(true, smartFiles);
    const header = within(screen.getByTestId("group-core")).getByRole("button", { name: /Core logic/ });
    expect(header.style.position).toBe("sticky");
  });

  it("renders the reviewer-ordered label and coloured totals", () => {
    renderTab(true, smartFiles);
    expect(screen.getByText("Reviewer-ordered diff")).toBeInTheDocument();
    expect(screen.getByText("+10").style.color).toBe("var(--code-add-text)");
    expect(screen.getAllByText("−0")[0]!.style.color).toBe("var(--code-del-text)");
  });

  it("uses only the newest review per agent and keeps null-agent reviews separate", () => {
    const old = { ...reviewOf([finding({ id: "old", title: "Old finding" })]), id: "r-old", created_at: "2026-11-29T09:00:00Z" };
    const fresh = { ...reviewOf([]), id: "r-new", created_at: "2026-11-29T10:00:00Z" };
    const anon = {
      ...reviewOf([finding({ id: "anon", title: "Anon finding", start_line: 3, end_line: 3 })]),
      id: "r-anon",
      agent_id: null,
      created_at: "2026-11-29T08:00:00Z",
    };
    renderTab(true, smartFiles, [old, fresh, anon]);
    expect(screen.queryByText("Old finding")).not.toBeInTheDocument();
    expect(screen.getByText("Anon finding")).toBeInTheDocument();
  });

  it("excludes dismissed findings from counters, dot and label but keeps the card", () => {
    renderTab(true, smartFiles, [reviewOf([finding({ dismissed_at: "2026-11-29T11:00:00Z" })])]);
    // No active finding → the file does not open by itself.
    expect(screen.queryByText("const b = 2;")).not.toBeInTheDocument();
    expect(screen.queryByTestId("group-finding-count")).not.toBeInTheDocument();
    expect(screen.queryByTestId("file-findings-dot")).not.toBeInTheDocument();
    expect(screen.queryByText("blocker")).not.toBeInTheDocument();
  });

  it("file cards start collapsed; a file with an active finding opens by itself", () => {
    renderTab(true, smartFiles, [reviewOf([finding()])]);
    // the core file with the finding is open: its added line is rendered
    expect(screen.getAllByText("const b = 2;")).toHaveLength(1);
  });

  it("Original order restores the GitHub file order without groups", () => {
    renderTab(true, smartFiles);
    fireEvent.click(screen.getByRole("button", { name: "Original order" }));
    expect(groupOrder()).toEqual([]);
    const paths = screen.getAllByText(/\.(ts|md|yaml)$/).map((el) => el.textContent);
    expect(paths).toEqual(smartFiles.map((f) => f.path));
  });
});

// ---- Deep link focus (?file / ?line from the PR brief) ----
describe("DiffTab focus", () => {
  const scrollIntoView = vi.fn();
  const target = { path: "src/engine.ts", line: 3, nonce: 1 };

  function view(focus?: { path: string; line: number | null; nonce: number }, tabFiles = smartFiles) {
    return (
      <NextIntlClientProvider locale="en" messages={{ prReview, shell }}>
        <DiffTab prId="pr-1" files={tabFiles} reviews={[]} canComment={false} focus={focus} />
      </NextIntlClientProvider>
    );
  }

  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  it("AC-9: opens a collapsed file and scrolls to the focused row (centered)", async () => {
    smart.data = smartResponse;
    render(view(target));
    // the file has no findings, so it would stay collapsed without the focus
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
    const row = scrollIntoView.mock.contexts[0] as HTMLElement;
    expect(row.getAttribute("data-new-line")).toBe("3");
    expect(row.getAttribute("data-highlighted")).toBe("true");
  });

  it("AC-9: opens a collapsed boilerplate group and the file inside it", async () => {
    smart.data = smartResponse;
    render(view({ path: "pnpm-lock.yaml", line: 2, nonce: 1 }));
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(screen.getByText("pnpm-lock.yaml")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Boilerplate/ })).toHaveAttribute("aria-expanded", "true");
    expect((scrollIntoView.mock.contexts[0] as HTMLElement).getAttribute("data-new-line")).toBe("2");
  });

  it("AC-11: a line outside the patch scrolls to the nearest line", async () => {
    smart.data = smartResponse;
    render(view({ path: "src/engine.ts", line: 15, nonce: 1 }));
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect((scrollIntoView.mock.contexts[0] as HTMLElement).getAttribute("data-new-line")).toBe("3");
  });

  it("AC-11: no line scrolls to the top of the opened file", async () => {
    smart.data = smartResponse;
    render(view({ path: "src/engine.ts", line: null, nonce: 1 }));
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    expect((scrollIntoView.mock.contexts[0] as HTMLElement).getAttribute("data-file-path")).toBe("src/engine.ts");
  });

  it("AC-9: the focus survives Smart Diff data arriving after it was set", async () => {
    smart.data = undefined; // flat DiffViewer first
    const { rerender } = render(view(target));
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    smart.data = smartResponse; // FileCards remount inside the role groups
    rerender(view(target));
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("group-core")).toBeInTheDocument();
    expect(screen.getByText("const c = 3;")).toBeInTheDocument();
  });

  it("AC-9: a second request with a fresh nonce scrolls again and reopens a closed file", async () => {
    smart.data = smartResponse;
    const { rerender } = render(view(target));
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText("src/engine.ts")); // collapse it
    expect(screen.queryByText("const c = 3;")).not.toBeInTheDocument();
    rerender(view({ ...target, nonce: 2 }));
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2));
    expect(screen.getByText("const c = 3;")).toBeInTheDocument();
  });

  it("AC-11: a path that is not in the PR files does not throw or scroll", () => {
    smart.data = smartResponse;
    expect(() => render(view({ path: "src/ghost.ts", line: 1, nonce: 1 }))).not.toThrow();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(screen.getByTestId("group-core")).toBeInTheDocument();
  });
});
