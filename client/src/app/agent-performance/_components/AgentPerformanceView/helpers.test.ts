import { describe, expect, it } from "vitest";
import type { AgentPerfRow } from "@devdigest/shared";
import { agentLooks, nextSort, sortRows } from "./helpers";
import { perfRow } from "./fixtures";

const names = (rows: AgentPerfRow[]) => rows.map((r) => r.agent_name);

describe("sortRows by accept rate", () => {
  const rows = [
    perfRow("Lucky", { accept_rate: 1, decisions: 1 }),
    perfRow("Idle", { runs: 0, accept_rate: null, decisions: 0 }),
    perfRow("Undecided", { accept_rate: null, decisions: 0 }),
    perfRow("Good", { accept_rate: 0.78, decisions: 50 }),
    perfRow("Weak", { accept_rate: 0.4, decisions: 5 }),
  ];

  it("never lets a small sample outrank a real one, in either direction", () => {
    expect(names(sortRows(rows, { key: "accept", desc: true }, 5))).toEqual(["Good", "Weak", "Lucky", "Undecided", "Idle"]);
    expect(names(sortRows(rows, { key: "accept", desc: false }, 5))).toEqual(["Weak", "Good", "Lucky", "Undecided", "Idle"]);
  });
});

it("sorts missing costs last and does not mutate the input", () => {
  const rows = [perfRow("None", { avg_cost_usd: null }), perfRow("Cheap", { avg_cost_usd: 0.01 }), perfRow("Dear", { avg_cost_usd: 0.5 })];
  expect(names(sortRows(rows, { key: "avgCost", desc: false }, 5))).toEqual(["Cheap", "Dear", "None"]);
  expect(names(rows)).toEqual(["None", "Cheap", "Dear"]);
});

it("nextSort flips the active column and starts a new one descending", () => {
  expect(nextSort({ key: "runs", desc: true }, "runs")).toEqual({ key: "runs", desc: false });
  expect(nextSort({ key: "runs", desc: true }, "accept")).toEqual({ key: "accept", desc: true });
  expect(nextSort({ key: "runs", desc: true }, "agent")).toEqual({ key: "agent", desc: false });
});

it("agentLooks gives agents distinct colours", () => {
  const rows = ["Security Reviewer", "Security Two", "Performance Reviewer", "Test Quality", "API Contract"].map((n) => perfRow(n));
  const looks = agentLooks(rows);
  expect(new Set(rows.map((r) => looks.get(r.agent_id)!.color)).size).toBe(rows.length);
  expect(looks.get("Security Reviewer")!.icon).toBe("Shield");
});
