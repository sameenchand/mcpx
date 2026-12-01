import { describe, expect, it } from "vitest";
import "../census/define";
import { selectServers } from "../census/census";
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
