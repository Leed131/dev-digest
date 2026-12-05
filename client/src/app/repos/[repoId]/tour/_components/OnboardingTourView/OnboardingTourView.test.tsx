import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../messages/en/onboarding.json";
import { OnboardingTourView } from "./OnboardingTourView";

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

function setup(query: unknown, generate: Record<string, unknown> = {}) {
  useOnboarding.mockReturnValue({ isLoading: false, isError: false, refetch: vi.fn(), ...(query as object) });
  useGenerateOnboarding.mockReturnValue({ mutate: generateMutate, isPending: false, isError: false, ...generate });
  render(
    <NextIntlClientProvider locale="en" messages={{ onboarding: messages }}>
      <OnboardingTourView repoId="r1" />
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
});
