import { describe, it, expect } from "vitest";
import type { BlastRadius } from "@devdigest/shared";
import { buildFullGraph, pathThrough } from "./helpers";

const blast: BlastRadius = {
  changed_symbols: [
    { name: "formatPrice", file: "lib/pricing.ts", kind: "function" },
    { name: "calculateDiscount", file: "lib/pricing.ts", kind: "function" },
  ],
  downstream: [
    {
      symbol: "formatPrice",
      callers: [
        { name: "buildNightlyReport", file: "jobs/nightly-report.job.ts", line: 8, crons: ["0 3 * * *"] },
        { name: "getInvoice", file: "routes/invoices.routes.ts", line: 10, endpoints: ["GET /invoices/:id"] },
      ],
      endpoints_affected: ["GET /invoices/:id"],
      crons_affected: ["0 3 * * *"],
    },
    {
      symbol: "calculateDiscount",
      callers: [{ name: "checkout", file: "routes/cart.routes.ts", line: 17, endpoints: ["POST /cart/checkout"] }],
      endpoints_affected: ["POST /cart/checkout"],
      crons_affected: [],
    },
  ],
  summary: "",
};

describe("buildFullGraph", () => {
  it("lays out four counted columns left to right with caller file:line", () => {
    const g = buildFullGraph(blast);
    expect(g.columns.map((c) => [c.kind, c.count])).toEqual([
      ["symbol", 2],
      ["caller", 3],
      ["endpoint", 2],
      ["cron", 1],
    ]);
    const xs = g.columns.map((c) => c.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    const caller = g.nodes.find((n) => n.text === "getInvoice")!;
    expect(caller.sub).toBe("invoices.routes.ts:10");
    expect(caller.tooltip).toBe("getInvoice — routes/invoices.routes.ts:10");
    expect(g.nodes.find((n) => n.kind === "symbol")!.tooltip).toBe("formatPrice (function) — lib/pricing.ts");
    expect(g.edges.map((e) => e.id)).toContain("caller:jobs/nightly-report.job.ts#buildNightlyReport->cron:0 3 * * *");
  });

  it("drops the cron column when there are no crons", () => {
    const g = buildFullGraph({ ...blast, downstream: [blast.downstream[1]!] });
    expect(g.columns.map((c) => c.kind)).toEqual(["symbol", "caller", "endpoint"]);
  });

  it("is empty when no symbol has callers", () => {
    const g = buildFullGraph({ ...blast, downstream: [] });
    expect(g.nodes).toHaveLength(0);
  });
});

describe("pathThrough", () => {
  it("collects upstream and downstream nodes of a symbol only", () => {
    const g = buildFullGraph(blast);
    const p = pathThrough(g, "symbol:formatPrice");
    expect(p.nodes).toEqual(
      new Set([
        "symbol:formatPrice",
        "caller:jobs/nightly-report.job.ts#buildNightlyReport",
        "caller:routes/invoices.routes.ts#getInvoice",
        "endpoint:GET /invoices/:id",
        "cron:0 3 * * *",
      ]),
    );
    expect(p.nodes.has("endpoint:POST /cart/checkout")).toBe(false);
  });

  it("walks upstream from an endpoint to its symbol", () => {
    const g = buildFullGraph(blast);
    const p = pathThrough(g, "endpoint:POST /cart/checkout");
    expect(p.nodes).toEqual(new Set(["endpoint:POST /cart/checkout", "caller:routes/cart.routes.ts#checkout", "symbol:calculateDiscount"]));
    expect(p.edges.size).toBe(2);
  });
});
