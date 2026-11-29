import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import type { FindingRecord, ReviewRecord } from "@devdigest/shared";

// Capture what each run accordion is told to target; the accordion itself is
// covered by its own tests.
const accordionProps: Record<string, unknown>[] = [];
vi.mock("../ReviewRunAccordion", () => ({
  ReviewRunAccordion: (p: Record<string, unknown>) => {
    accordionProps.push(p);
    return null;
  },
}));
vi.mock("../RunStatus", () => ({ RunStatus: () => null }));
vi.mock("../RunHistory/RunHistory", () => ({ RunHistory: () => null }));
vi.mock("next-intl", () => ({ useTranslations: () => (k: string) => k }));

import { FindingsTab } from "./FindingsTab";

afterEach(() => {
  cleanup();
  accordionProps.length = 0;
});

const review = (id: string, runId: string, findingIds: string[]) =>
  ({ id, run_id: runId, findings: findingIds.map((fid) => ({ id: fid }) as FindingRecord) }) as ReviewRecord;

function renderTab(focusFindingId: string | null) {
  return render(
    <FindingsTab
      prId="pr1"
      liveRunIds={[]}
      reviewRunning={false}
      lethalTrifecta={[]}
      runs={[review("r1", "run-1", ["a"]), review("r2", "run-2", ["b", "c"])]}
      prRuns={[]}
      prCommits={[]}
      cancelMutation={{ mutate: vi.fn(), isPending: false } as never}
      onOpenTrace={() => {}}
      onDelete={() => {}}
      onRunDone={() => {}}
      focusFindingId={focusFindingId}
    />,
  );
}

describe("FindingsTab deep link", () => {
  it("targets the run that holds ?finding=<id> and that finding", () => {
    renderTab("c");
    const last = accordionProps.filter((p) => (p.review as ReviewRecord).run_id === "run-2").at(-1)!;
    expect(last).toMatchObject({ targetRunId: "run-2", targetFindingId: "c" });
  });

  it("targets nothing without a finding id", () => {
    renderTab(null);
    expect(accordionProps.every((p) => p.targetRunId === null)).toBe(true);
  });
});
