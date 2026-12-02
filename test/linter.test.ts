import { describe, expect, it } from "vitest";
import { CONTEXT_COST_RULE, contextCostTier, lintMcpServer } from "../src/lib/linter";
import type { InspectResult } from "../src/lib/types";

function server(overrides: Partial<InspectResult>): InspectResult {
  return {
    url: "test",
    serverInfo: { name: "fixture", version: "1.0.0" },
    capabilities: { tools: true, resources: false, prompts: false },
    tools: [],
    resources: [],
    prompts: [],
    transport: "stdio",
    connectionTimeMs: 1,
    ...overrides,
  };
}

const goodTool = {
  name: "get_weather",
  description: "Look up the current weather conditions for a named city.",
  inputSchema: {
    type: "object",
    properties: { city: { type: "string", description: "City name" } },
    required: ["city"],
  },
};

describe("lintMcpServer", () => {
  it("gives a clean, well-described server an A with no issues", () => {
    const report = lintMcpServer(server({ tools: [goodTool] }));
    expect(report.grade).toBe("A");
    expect(report.score).toBe(100);
    expect(report.issues).toEqual([]);
    expect(report.tokenEstimate.total).toBeGreaterThan(0);
    expect(report.tokenEstimate.perTool).toHaveLength(1);
  });

  it("scores an empty server 0 with an error", () => {
    const report = lintMcpServer(server({}));
    expect(report.score).toBe(0);
    expect(report.grade).toBe("F");
    expect(report.issues.map((i) => i.rule)).toContain("server-empty");
  });

  it("reports the specific rule for each schema defect", () => {
    const report = lintMcpServer(
      server({
        tools: [
          { name: "do", inputSchema: { type: "object", properties: { x: {} }, required: ["missing"] } },
        ],
      }),
    );
    const rules = report.issues.map((i) => i.rule);
    expect(rules).toEqual(
      expect.arrayContaining([
        "tool-no-description",
        "prop-no-description",
        "prop-no-type",
        "required-not-in-properties",
      ]),
    );
    expect(report.summary.errors).toBe(2);
    expect(report.summary.warnings).toBe(2);
    // 100 - 2*15 - 2*5 = 60
    expect(report.score).toBe(60);
    expect(report.grade).toBe("C");
  });

  it("flags duplicate tool names", () => {
    const report = lintMcpServer(server({ tools: [goodTool, goodTool] }));
    expect(report.issues.map((i) => i.rule)).toContain("server-duplicate-tools");
  });

  it("explains an F that comes only from warnings", () => {
    // 14 warnings: 100 - 14*5 + 5 (well-described bonus) = 35, below the D floor of 40.
    const noisy = Array.from({ length: 14 }, (_, i) => ({
      name: `tool_${i}`,
      description: "A reasonably long description of this tool.",
      inputSchema: { type: "object", properties: { q: { type: "string" } }, required: ["q"] },
    }));
    const report = lintMcpServer(server({ tools: noisy }));
    expect(report.grade).toBe("F");
    expect(report.issues.map((i) => i.rule)).toContain("server-grade-f");
  });
});

describe("context cost", () => {
  // Each copy is a clean tool, so only its size can affect the grade
  const bulkTools = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      ...goodTool,
      name: `get_weather_${i}`,
      description: `Look up the current weather conditions for a named city. ${"Region notes. ".repeat(18)}`,
    }));

  it("leaves a small server alone", () => {
    expect(contextCostTier(10_000)).toBeNull();
    const report = lintMcpServer(server({ tools: [goodTool] }));
    expect(report.issues.some((i) => i.rule === CONTEXT_COST_RULE)).toBe(false);
  });

  it("caps an otherwise clean server at B above 10,000 tokens", () => {
    const report = lintMcpServer(server({ tools: bulkTools(120) }));
    expect(report.tokenEstimate.total).toBeGreaterThan(10_000);
    expect(report.tokenEstimate.total).toBeLessThan(25_000);
    expect(report.issues.map((i) => [i.rule, i.severity])).toEqual([[CONTEXT_COST_RULE, "warning"]]);
    expect(report.score).toBe(89);
    expect(report.grade).toBe("B");
  });

  it("fails a server above 100,000 tokens and explains why", () => {
    const report = lintMcpServer(server({ tools: bulkTools(900) }));
    expect(report.tokenEstimate.total).toBeGreaterThan(100_000);
    expect(report.grade).toBe("F");
    expect(report.score).toBe(39);
    const issue = report.issues.find((i) => i.rule === CONTEXT_COST_RULE);
    expect(issue?.severity).toBe("error");
    expect(issue?.message).toContain("capped at F");
    expect(report.issues.some((i) => i.rule === "server-grade-f")).toBe(false);
  });

  it("picks the tier by size", () => {
    expect(contextCostTier(10_001)?.maxScore).toBe(89);
    expect(contextCostTier(25_001)?.maxScore).toBe(74);
    expect(contextCostTier(50_001)?.maxScore).toBe(59);
    expect(contextCostTier(100_001)?.maxScore).toBe(39);
  });
});
