import { describe, it, expect } from "vitest";
import type { BlastRadius } from "@devdigest/shared";
import { blastStats, callerLabel, degradedReason, symbolsWithoutCallers, unattributedEndpoints } from "./helpers";

const blast: BlastRadius = {
  changed_symbols: [
    { name: "a", file: "src/a.ts", kind: "function" },
    { name: "b", file: "src/b.ts", kind: "function" },
    { name: "c", file: "src/c.ts", kind: "function" },
  ],
  downstream: [
    {
      symbol: "a",
      callers: [
        { name: "x", file: "f1.ts", line: 1 },
        { name: "y", file: "f1.ts", line: 2 },
      ],
      endpoints_affected: ["GET /a"],
      crons_affected: ["@daily"],
    },
    {
      symbol: "b",
      callers: [{ name: "z", file: "f2.ts", line: 3 }],
      endpoints_affected: ["GET /a", "POST /b"],
      crons_affected: ["@daily", "@hourly"],
    },
  ],
  summary: "s",
  impacted_endpoints: ["GET /a", "POST /b", "GET /lost"],
};

describe("blastStats", () => {
  it("counts symbols, callers and unique endpoints/crons across groups", () => {
    expect(blastStats(blast)).toEqual({ symbols: 3, callers: 3, endpoints: 3, crons: 2 });
  });

  it("works for a legacy payload without the optional fields", () => {
    expect(blastStats({ changed_symbols: [], downstream: [], summary: "" })).toEqual({
      symbols: 0,
      callers: 0,
      endpoints: 0,
      crons: 0,
    });
  });
});

describe("blast helpers", () => {
  it("finds endpoints no group claims", () => {
    expect(unattributedEndpoints(blast)).toEqual(["GET /lost"]);
  });
  it("lists symbols without callers", () => {
    expect(symbolsWithoutCallers(blast)).toEqual(["c"]);
  });
  it("labels callers as file:line", () => {
    expect(callerLabel({ file: "src/x.ts", line: 7 })).toBe("src/x.ts:7");
  });
  it("defaults a missing reason to no_data", () => {
    expect(degradedReason(blast)).toBe("no_data");
    expect(degradedReason({ ...blast, reason: "index_failed" })).toBe("index_failed");
  });
});
