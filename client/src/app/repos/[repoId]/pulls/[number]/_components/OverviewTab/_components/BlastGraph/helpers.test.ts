import { describe, it, expect } from "vitest";
import type { BlastRadius } from "@devdigest/shared";
import { buildGraph, truncate } from "./helpers";

const blast = (over: Partial<BlastRadius> = {}): BlastRadius => ({
  changed_symbols: [{ name: "rateLimit", file: "src/rl.ts", kind: "function" }],
  downstream: [
    {
      symbol: "rateLimit",
      callers: [
        { name: "publicRouter", file: "src/a.ts", line: 1, endpoints: ["GET /items", "POST /hooks"] },
        { name: "healthCheck", file: "src/b.ts", line: 2 },
      ],
      endpoints_affected: ["GET /items", "POST /hooks"],
      crons_affected: [],
    },
  ],
  summary: "",
  ...over,
});

describe("truncate", () => {
  it("cuts long labels with an ellipsis", () => {
    expect(truncate("short")).toBe("short");
    expect(truncate("GET /api/public/items", 10)).toBe("GET /api/…");
  });
});

describe("buildGraph", () => {
  it("lays out symbol -> callers -> endpoints with caller->endpoint edges", () => {
    const g = buildGraph(blast());
    expect(g.nodes.filter((n) => n.kind === "symbol").map((n) => n.text)).toEqual(["rateLimit()"]);
    expect(g.nodes.filter((n) => n.kind === "caller").map((n) => n.text)).toEqual(["publicRouter", "healthCheck"]);
    expect(g.nodes.filter((n) => n.kind === "endpoint").map((n) => n.text)).toEqual(["GET /items", "POST /hooks"]);
    const pairs = g.edges.map((e) => e.id);
    expect(pairs).toContain("symbol:rateLimit->caller:src/a.ts#publicRouter");
    expect(pairs).toContain("caller:src/a.ts#publicRouter->endpoint:GET /items");
    expect(pairs).toContain("caller:src/a.ts#publicRouter->endpoint:POST /hooks");
    expect(pairs.some((p) => p.startsWith("caller:src/b.ts#healthCheck->endpoint"))).toBe(false);
    const [sym, caller, ep] = [g.nodes[0]!, g.nodes.find((n) => n.kind === "caller")!, g.nodes.find((n) => n.kind === "endpoint")!];
    expect(sym.x).toBeLessThan(caller.x);
    expect(caller.x).toBeLessThan(ep.x);
  });

  it("caps each column and adds a '+N more' node", () => {
    const callers = Array.from({ length: 15 }, (_, i) => ({ name: `fn${i}`, file: `src/f${i}.ts`, line: i + 1 }));
    const g = buildGraph(
      blast({ downstream: [{ symbol: "x", callers, endpoints_affected: [], crons_affected: [] }] }),
      12,
    );
    const callerNodes = g.nodes.filter((n) => n.kind === "caller");
    expect(callerNodes).toHaveLength(12);
    const more = g.nodes.find((n) => n.kind === "more")!;
    expect(more.hidden).toBe(3);
    expect(g.edges.some((e) => e.to === more.id)).toBe(true);
    expect(g.edges.every((e) => g.nodes.some((n) => n.id === e.from) && g.nodes.some((n) => n.id === e.to))).toBe(true);
  });

  it("is empty when no symbol has callers", () => {
    const g = buildGraph(blast({ downstream: [] }));
    expect(g.nodes).toHaveLength(0);
    expect(g.edges).toHaveLength(0);
  });
});
