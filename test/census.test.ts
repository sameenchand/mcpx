import { describe, expect, it } from "vitest";
import "../census/define";
import { interleaveBySite, pool, selectServers, siteOf } from "../census/census";
import { buildReport } from "../census/report";

const OFFICIAL = "io.modelcontextprotocol.registry/official";
const entry = (name: string, meta: object, remotes?: object[]) => ({
  server: { name, remotes },
  _meta: { [OFFICIAL]: meta },
});

describe("selectServers", () => {
  it("keeps only the latest active version of servers with a remote", () => {
    const picked = selectServers([
      entry("a", { isLatest: true, status: "active" }, [{ url: "https://a.example/mcp" }]),
      entry("a", { isLatest: false, status: "active" }, [{ url: "https://old.example/mcp" }]),
      entry("b", { isLatest: true, status: "deleted" }, [{ url: "https://b.example/mcp" }]),
      entry("c", { isLatest: true, status: "active" }),
      entry("a", { isLatest: true, status: "active" }, [{ url: "https://dup.example/mcp" }]),
    ] as never);
    expect(picked.map((e) => e.server.name)).toEqual(["a"]);
    expect(picked[0]!.server.remotes![0]!.url).toBe("https://a.example/mcp");
  });
});

describe("buildReport", () => {
  it("summarises outcomes, grades and rules", () => {
    const md = buildReport({
      generatedAt: "2026-11-29T00:00:00.000Z",
      registry: { activeServers: 100, withRemote: 4, scanned: 4 },
      rows: [
        { name: "a", host: "a", status: "ok", grade: "A", score: 100, tokens: 300, tools: 2, transport: "http", rules: {} },
        {
          name: "b",
          host: "b",
          status: "ok",
          grade: "F",
          score: 10,
          tokens: 20000,
          tools: 40,
          transport: "http",
          rules: { "tool-no-description": 3, "sec-prompt-injection": 1 },
        },
        { name: "c", host: "c", status: "auth-required" },
        { name: "d", host: "d", status: "timeout" },
      ],
    });
    expect(md).toContain("# MCP registry census — 2026-11-29");
    expect(md).toContain("| Answered and could be graded | 2 | 50% |");
    expect(md).toContain("| F | 1 | 50% |");
    expect(md).toContain("`sec-prompt-injection`");
    expect(md).toContain("1 servers (50%) cost more than 10,000 tokens");
  });
});

describe("regradeRow", () => {
  const row = (over: object) => ({ name: "x/y", host: "y.dev", status: "ok" as const, grade: "A", score: 100, tokens: 500, errors: 0, warnings: 0, rules: {}, ...over });

  it("leaves small and ungraded servers untouched", async () => {
    const { regradeRow } = await import("../census/regrade");
    const small = row({});
    expect(regradeRow(small)).toBe(small);
    const closed = { name: "x/z", host: "z.dev", status: "auth-required" as const };
    expect(regradeRow(closed)).toBe(closed);
  });

  it("caps the score, records the rule and is safe to run twice", async () => {
    const { regradeRow } = await import("../census/regrade");
    const once = regradeRow(row({ tokens: 12_000 }));
    expect(once).toMatchObject({ score: 89, grade: "B", warnings: 1, errors: 0, rules: { "server-high-context-cost": 1 } });
    expect(regradeRow(once)).toBe(once);

    expect(regradeRow(row({ tokens: 554_070 }))).toMatchObject({ score: 39, grade: "F", errors: 1 });
    expect(regradeRow(row({ tokens: 30_000, score: 50, grade: "D" }))).toMatchObject({ score: 50, grade: "D", errors: 1 });
  });

  it("replaces the grade-F marker when context cost now explains the F", async () => {
    const { regradeRow } = await import("../census/regrade");
    const next = regradeRow(row({ tokens: 60_000, score: 10, grade: "F", errors: 1, warnings: 40, rules: { "prop-no-description": 40, "server-grade-f": 1 } }));
    expect(next.rules).toEqual({ "prop-no-description": 40, "server-high-context-cost": 1 });
    expect(next.errors).toBe(1);
  });
});

describe("siteOf", () => {
  it("groups a provider's subdomains and keeps shared-hosting customers apart", () => {
    expect(siteOf("weather.usefulapi.io")).toBe("usefulapi.io");
    expect(siteOf("mcp.example.co.uk")).toBe("example.co.uk");
    expect(siteOf("a.alice.workers.dev")).toBe("alice.workers.dev");
    expect(siteOf("bob.vercel.app")).toBe("bob.vercel.app");
    expect(siteOf("localhost:3000")).toBe("localhost");
  });
});

describe("interleaveBySite", () => {
  it("spreads one site's servers through the run", () => {
    const order = interleaveBySite(["a1", "a2", "a3", "b1", "c1", "c2"], (s) => s[0]!);
    expect(order).toEqual(["a1", "b1", "c1", "a2", "c2", "a3"]);
  });
});

describe("pool", () => {
  it("keeps results in order and limits work per group", async () => {
    let inFlight = 0;
    let most = 0;
    const out = await pool(
      ["a", "a", "a", "a", "b", "b"],
      4,
      async (item, i) => {
        if (item === "a") {
          inFlight++;
          most = Math.max(most, inFlight);
        }
        await new Promise((r) => setTimeout(r, 5));
        if (item === "a") inFlight--;
        return `${item}${i}`;
      },
      { keyOf: (item) => item, perKey: 2 },
    );
    expect(out).toEqual(["a0", "a1", "a2", "a3", "b4", "b5"]);
    expect(most).toBe(2);
  });
});

describe("appendRun", () => {
  const snapshot = (date: string, rows: Array<[string, number | null]>) => ({
    generatedAt: `${date}T06:00:00.000Z`,
    rows: rows.map(([name, score]) =>
      score === null
        ? { name, host: "h", status: "auth-required" as const }
        : { name, host: "h", status: "ok" as const, score },
    ),
  });

  it("aligns each server's scores with the runs", async () => {
    const { appendRun } = await import("../census/history");
    const first = appendRun(null, snapshot("2026-12-02", [["a", 90], ["b", null], ["c", 40]]));
    expect(first).toEqual({ runs: ["2026-12-02"], scores: { a: [90], c: [40] } });

    const second = appendRun(first, snapshot("2026-12-07", [["a", 95], ["b", 70], ["d", 60]]));
    expect(second.runs).toEqual(["2026-12-02", "2026-12-07"]);
    expect(second.scores).toEqual({ a: [90, 95], b: [null, 70], c: [40, null], d: [null, 60] });
    expect(first.runs).toHaveLength(1);
  });

  it("replaces a run from the same day", async () => {
    const { appendRun } = await import("../census/history");
    const once = appendRun(null, snapshot("2026-12-02", [["a", 90]]));
    const again = appendRun(once, snapshot("2026-12-02", [["a", 80]]));
    expect(again).toEqual({ runs: ["2026-12-02"], scores: { a: [80] } });
  });

  it("keeps a year of runs and forgets servers with no score left", async () => {
    const { appendRun, MAX_RUNS } = await import("../census/history");
    let history = appendRun(null, snapshot("2025-01-01", [["gone", 50]]));
    for (let week = 1; week <= MAX_RUNS; week++) {
      const date = new Date(Date.UTC(2025, 0, 1 + week * 7)).toISOString().slice(0, 10);
      history = appendRun(history, snapshot(date, [["a", week]]));
    }
    expect(history.runs).toHaveLength(MAX_RUNS);
    expect(history.scores.a).toHaveLength(MAX_RUNS);
    expect(history.scores.gone).toBeUndefined();
  });
});
