import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../messages/en/onboarding.json";
import { OnboardingTourView } from "./OnboardingTourView";
import { makeSkeleton, makeTour } from "./fixtures";

const useOnboarding = vi.fn();
const generateMutate = vi.fn();
const useGenerateOnboarding = vi.fn();
const resyncMutate = vi.fn();
vi.mock("@/lib/hooks/onboarding", () => ({
  useOnboarding: (...a: unknown[]) => useOnboarding(...a),
  useGenerateOnboarding: (...a: unknown[]) => useGenerateOnboarding(...a),
}));
vi.mock("@/lib/hooks/repo-intel", () => ({
  useResyncRepoIntel: () => ({ mutate: resyncMutate, isPending: false }),
}));
vi.mock("@/lib/repo-context", () => ({
  useActiveRepo: () => ({ repos: [{ id: "r1", full_name: "acme/payments-api", default_branch: "main" }] }),
  useRepoNotFound: () => false,
}));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/repo-not-found", () => ({ RepoNotFound: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

function setup(query: unknown, generate: Record<string, unknown> = {}, shared = false) {
  useOnboarding.mockReturnValue({ isLoading: false, isError: false, refetch: vi.fn(), ...(query as object) });
  useGenerateOnboarding.mockReturnValue({ mutate: generateMutate, isPending: false, isError: false, ...generate });
  render(
    <NextIntlClientProvider locale="en" messages={{ onboarding: messages }}>
      <OnboardingTourView repoId="r1" shared={shared} />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("OnboardingTourView states", () => {
  it("AC-4: a repo without a tour shows the Generate call to action", () => {
    setup({ data: { tour: null, index: { status: "full", files_indexed: 10, head_sha: "abc" } } });
    expect(screen.getByText("No onboarding tour yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Generate tour" }));
    expect(generateMutate).toHaveBeenCalledTimes(1);
  });

  it("AC-4: a repo without an index is asked to index first", () => {
    setup({ data: { tour: null, index: { status: "none", files_indexed: 0, head_sha: null } } });
    expect(screen.getByText("Index this repository first")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Index repository" }));
    expect(resyncMutate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Generate tour" })).toBeNull();
  });

  it("AC-31: shows a spinner status while the first generation is pending", () => {
    setup({ data: { tour: null, index: { status: "full", files_indexed: 10, head_sha: "abc" } } }, { isPending: true });
    expect(screen.getByRole("status").textContent).toContain("Generating the tour");
  });

  it("AC-31: shows a loading status while the stored tour is being fetched", () => {
    setup({ isLoading: true });
    expect(screen.getByRole("status").textContent).toContain("Loading the onboarding tour");
  });

  it("AC-31: a failed load shows a retry state, not a blank screen", () => {
    setup({ isError: true, error: new Error("boom") });
    expect(screen.getByText("Couldn’t load the onboarding tour")).toBeTruthy();
  });

  const INDEX = { status: "full", files_indexed: 12450, head_sha: "abc123" };

  it("AC-2: shows the title, meta line, Regenerate, Share link and the On this page nav", () => {
    setup({ data: { tour: makeTour(), index: INDEX } });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Onboarding for payments-api");
    expect(screen.getByText(/Generated from index of 12,450 files · last refreshed 2 hours ago/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Regenerate" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Share link" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "On this page" })).toBeTruthy();
  });

  it("AC-3: the On this page nav links to the section anchors in order", () => {
    setup({ data: { tour: makeTour(), index: INDEX } });
    const nav = screen.getByRole("navigation", { name: "On this page" });
    const hrefs = Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["#architecture-overview", "#critical-paths", "#how-to-run-locally", "#guided-reading-path", "#first-tasks"]);
  });

  it("AC-14: the nav omits First tasks for a skeleton tour", () => {
    setup({ data: { tour: makeSkeleton(), index: INDEX } });
    const nav = screen.getByRole("navigation", { name: "On this page" });
    expect(nav.querySelectorAll("a")).toHaveLength(4);
  });

  it("AC-16: states 'based on top N of M files' when files were excluded", () => {
    setup({ data: { tour: makeTour(), index: INDEX } });
    expect(screen.getByText("Based on top 50 of 12,450 indexed files")).toBeTruthy();
  });

  it("AC-2, AC-16: header and caption agree when the tree has more files than the index", () => {
    setup({ data: { tour: makeTour({ files_considered: 10, files_indexed: 98, files_total: 115 }), index: INDEX } });
    expect(screen.getByText(/Generated from index of 98 of 115 files · last refreshed/)).toBeTruthy();
    expect(screen.getByText("Based on top 10 of 98 indexed files")).toBeTruthy();
  });

  it("AC-16: no caption when every file was considered", () => {
    setup({ data: { tour: makeTour({ files_considered: 40, files_total: 40, files_indexed: 40 }), index: INDEX } });
    expect(screen.queryByText(/Based on top/)).toBeNull();
  });

  it("AC-24: a stale tour shows the stale banner; a fresh one does not", () => {
    setup({ data: { tour: makeTour({ is_stale: true }), index: INDEX } });
    expect(screen.getByText(/older commit than the current index/)).toBeTruthy();
    cleanup();
    setup({ data: { tour: makeTour(), index: INDEX } });
    expect(screen.queryByText(/older commit than the current index/)).toBeNull();
  });

  it("AC-20: tells the reader when hotness is unavailable", () => {
    setup({ data: { tour: makeTour({ hotness_available: false }), index: INDEX } });
    expect(screen.getByText(/Change history is unavailable/)).toBeTruthy();
  });

  it("AC-27: the shared view hides Regenerate but keeps Share link", () => {
    setup({ data: { tour: makeTour(), index: INDEX } }, {}, true);
    expect(screen.queryByRole("button", { name: "Regenerate" })).toBeNull();
    expect(screen.getByRole("button", { name: "Share link" })).toBeTruthy();
  });

  it("AC-27: a 404 from the API renders the not-found state", async () => {
    const { ApiError } = await import("@/lib/api");
    setup({ isError: true, error: new ApiError("nope", 404) });
    expect(screen.getByText("Tour not found")).toBeTruthy();
  });

  it("AC-31: Regenerate shows progress and is disabled while pending, and keeps the tour visible", () => {
    setup({ data: { tour: makeTour(), index: INDEX } }, { isPending: true });
    expect(screen.getByRole("button", { name: "Regenerating…" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(/Generating the tour/)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("AC-2: Regenerate triggers one generate call", () => {
    setup({ data: { tour: makeTour(), index: INDEX } });
    fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(generateMutate).toHaveBeenCalledTimes(1);
  });
});
