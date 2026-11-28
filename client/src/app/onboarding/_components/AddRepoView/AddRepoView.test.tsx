/**
 * AddRepoView — paste a GitHub URL, add the repo, land on its PR list. A
 * server error is shown inline; Esc / Cancel / the close button go home.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/en/onboarding.json";
import { ApiError } from "@/lib/api";
import { AddRepoView } from "./AddRepoView";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const mutateAsync = vi.fn();
vi.mock("@/lib/hooks", () => ({ useAddRepo: () => ({ mutateAsync, isPending: false }) }));

afterEach(cleanup);
beforeEach(() => {
  push.mockReset();
  mutateAsync.mockReset();
});

function renderView() {
  return render(
    <NextIntlClientProvider locale="en" messages={{ onboarding: messages }}>
      <AddRepoView />
    </NextIntlClientProvider>,
  );
}

const urlInput = () => screen.getByPlaceholderText("https://github.com/owner/repo");
const submitButton = () => screen.getByRole("button", { name: "Add repository" });

describe("AddRepoView", () => {
  it("adds the trimmed URL and opens the new repo's PR list", async () => {
    mutateAsync.mockResolvedValueOnce({ id: "repo-9" });
    renderView();

    expect(screen.getByRole("heading", { name: "Add a repository" })).toBeInTheDocument();
    expect(screen.getByText("Repository URL")).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();

    fireEvent.change(urlInput(), { target: { value: "  https://github.com/acme/payments-api " } });
    fireEvent.click(submitButton());

    await waitFor(() => expect(push).toHaveBeenCalledWith("/repos/repo-9/pulls"));
    expect(mutateAsync).toHaveBeenCalledWith("https://github.com/acme/payments-api");
  });

  it("shows the server error inline and stays on the screen", async () => {
    mutateAsync.mockRejectedValueOnce(new ApiError("Not a GitHub repository URL", 422));
    renderView();

    fireEvent.change(urlInput(), { target: { value: "https://example.com/x" } });
    fireEvent.keyDown(urlInput(), { key: "Enter" });

    expect(await screen.findByRole("alert")).toHaveTextContent("Not a GitHub repository URL");
    expect(push).not.toHaveBeenCalled();
  });

  it("links to Settings → API Keys and closes on Escape or Cancel", () => {
    renderView();

    fireEvent.click(screen.getByRole("link", { name: "Settings → API Keys" }));
    expect(push).toHaveBeenLastCalledWith("/settings/api-keys");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(push).toHaveBeenLastCalledWith("/");

    push.mockReset();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(push).toHaveBeenCalledWith("/");
  });
});
