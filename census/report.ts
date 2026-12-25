/**
 * Turns census/data/latest.json.gz into census/REPORT.md.
 *
 *   pnpm census:report
 */

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import "./define.js";
import { readJson, type CensusRow } from "./census.js";

interface Data {
  generatedAt: string;
  registry: { activeServers: number; withRemote: number; scanned: number };
  rows: CensusRow[];
}

const pct = (n: number, d: number) => {
  if (d === 0 || n === 0) return "0%";
  const share = (n / d) * 100;
  if (share < 0.1) return "<0.1%";
  return `${share.toFixed(share < 10 ? 1 : 0)}%`;
};
const num = (n: number) => n.toLocaleString("en-US");

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
}

const SECOND_LEVEL = new Set(["co", "com", "org", "net", "ac", "gov", "edu"]);

/** Groups hosts by parent domain: `a.example.com` and `b.example.com` count together. */
export function hostGroup(host: string): string {
  const parts = host.split(":")[0]!.split(".");
  // Country suffixes such as co.uk and com.au need one more label to name a site.
  const twoPartSuffix = parts.length > 2 && parts[parts.length - 1]!.length === 2 && SECOND_LEVEL.has(parts[parts.length - 2]!);
  const keep = twoPartSuffix ? 3 : 2;
  return parts.length > keep ? parts.slice(1).join(".") : parts.join(".");
}

function table(head: string[], rows: Array<Array<string | number>>): string {
  return [
    `| ${head.join(" | ")} |`,
    `| ${head.map((_, i) => (i === 0 ? "---" : "---:")).join(" | ")} |`,
    ...rows.map((r) => `| ${r.join(" | ")} |`),
  ].join("\n");
}

const STATUS_LABEL: Record<string, string> = {
  ok: "Answered and could be graded",
  "auth-required": "Requires sign-in or an API key",
  "needs-config": "Needs configuration before connecting",
  "protocol-error": "Reachable, but the MCP handshake or listing failed",
  "rate-limited": "Refused the request with a rate limit",
  timeout: "No answer within the time limit",
  unreachable: "Could not be reached",
  error: "Other error",
};

export function buildReport(data: Data): string {
  const rows = data.rows;
  const ok = rows.filter((r) => r.status === "ok");
  const date = data.generatedAt.slice(0, 10);

  const statusCount = new Map<string, number>();
  for (const r of rows) statusCount.set(r.status, (statusCount.get(r.status) ?? 0) + 1);

  const grades = ["A", "B", "C", "D", "F"].map((g) => [g, ok.filter((r) => r.grade === g).length] as const);

  const tokens = ok.map((r) => r.tokens ?? 0).sort((a, b) => a - b);
  const tools = ok.map((r) => r.tools ?? 0).sort((a, b) => a - b);
  const noTools = ok.filter((r) => (r.tools ?? 0) === 0).length;

  const ruleServers = new Map<string, number>();
  for (const r of ok) for (const rule of Object.keys(r.rules ?? {})) ruleServers.set(rule, (ruleServers.get(rule) ?? 0) + 1);
  const topRules = [...ruleServers.entries()].sort((a, b) => b[1] - a[1]);
  const secRules = topRules.filter(([rule]) => rule.startsWith("sec-"));
  const withSec = ok.filter((r) => Object.keys(r.rules ?? {}).some((x) => x.startsWith("sec-"))).length;

  const transports = new Map<string, number>();
  for (const r of ok) transports.set(r.transport ?? "unknown", (transports.get(r.transport ?? "unknown") ?? 0) + 1);

  const out: string[] = [];
  out.push(`# MCP registry census — ${date}`);
  out.push("");
  out.push(
    `Every remote server in the [official MCP registry](https://registry.modelcontextprotocol.io) was contacted once and checked with the same rules as \`mcpx lint\`. Only public metadata was read. No tools were called and no credentials were sent.`,
  );
  out.push("");
  out.push("## Coverage");
  out.push("");
  out.push(
    table(
      ["", "Servers"],
      [
        ["Active servers in the registry", num(data.registry.activeServers)],
        [
          "With a remote endpoint",
          `${num(data.registry.withRemote)} (${pct(data.registry.withRemote, data.registry.activeServers)})`,
        ],
        ["Contacted in this run", num(rows.length)],
      ],
    ),
  );
  out.push("");
  out.push("## What happened when we connected");
  out.push("");
  out.push(
    table(
      ["Outcome", "Servers", "Share"],
      [...statusCount.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([s, n]) => [STATUS_LABEL[s] ?? s, num(n), pct(n, rows.length)]),
    ),
  );
  out.push("");
  out.push(`## Grades (${num(ok.length)} servers that answered)`);
  out.push("");
  out.push(table(["Grade", "Servers", "Share"], grades.map(([g, n]) => [g, num(n), pct(n, ok.length)])));
  out.push("");
  out.push("## Context cost");
  out.push("");
  out.push("Estimated tokens an agent spends just loading a server's tool definitions.");
  out.push("");
  out.push(
    table(
      ["", "Tokens", "Tools"],
      [
        ["Median", num(quantile(tokens, 0.5)), num(quantile(tools, 0.5))],
        ["90th percentile", num(quantile(tokens, 0.9)), num(quantile(tools, 0.9))],
        ["99th percentile", num(quantile(tokens, 0.99)), num(quantile(tools, 0.99))],
        ["Largest", num(tokens[tokens.length - 1] ?? 0), num(tools[tools.length - 1] ?? 0)],
      ],
    ),
  );
  out.push("");
  out.push(
    `${num(ok.filter((r) => (r.tokens ?? 0) > 10_000).length)} servers (${pct(ok.filter((r) => (r.tokens ?? 0) > 10_000).length, ok.length)}) cost more than 10,000 tokens. ${num(noTools)} (${pct(noTools, ok.length)}) expose no tools at all.`,
  );
  out.push("");
  out.push("## Most common problems");
  out.push("");
  out.push(
    table(
      ["Rule", "Servers affected", "Share"],
      topRules.slice(0, 15).map(([rule, n]) => [`\`${rule}\``, num(n), pct(n, ok.length)]),
    ),
  );
  out.push("");
  out.push("## Security findings");
  out.push("");
  if (secRules.length === 0) {
    out.push("No security rule fired on any server in this run.");
  } else {
    out.push(
      `${num(withSec)} servers (${pct(withSec, ok.length)}) triggered at least one security rule. These are pattern matches on tool metadata and need a human look before calling any server malicious.`,
    );
    out.push("");
    out.push(table(["Rule", "Servers", "Share"], secRules.map(([rule, n]) => [`\`${rule}\``, num(n), pct(n, ok.length)])));
  }
  out.push("");
  const hinted = ok.filter((r) => r.hints && (r.tools ?? 0) > 0);
  if (hinted.length > 0) {
    const all = (key: "titled" | "behaviour" | "output") => hinted.filter((r) => r.hints![key] === r.tools).length;
    const some = (key: "titled" | "behaviour" | "output") => hinted.filter((r) => r.hints![key] > 0).length;
    out.push("## What directory reviews ask for");
    out.push("");
    out.push(
      `Client directories ask each tool for a display title and an explicit read-only or destructive hint, and typed results help clients that call tools from code. Of the ${num(hinted.length)} graded servers with tools:`,
    );
    out.push("");
    out.push(
      table(
        ["", "On every tool", "On at least one tool"],
        [
          ["Display title", `${num(all("titled"))} (${pct(all("titled"), hinted.length)})`, `${num(some("titled"))} (${pct(some("titled"), hinted.length)})`],
          ["Read-only or destructive hint", `${num(all("behaviour"))} (${pct(all("behaviour"), hinted.length)})`, `${num(some("behaviour"))} (${pct(some("behaviour"), hinted.length)})`],
          ["Output schema", `${num(all("output"))} (${pct(all("output"), hinted.length)})`, `${num(some("output"))} (${pct(some("output"), hinted.length)})`],
        ],
      ),
    );
    out.push("");
  }
  const locked = rows.filter((r) => r.status === "auth-required" && r.auth);
  if (locked.length > 0) {
    const kinds: Array<[string, string]> = [
      ["oauth", "A standard client can sign in by itself"],
      ["partial", "OAuth is advertised, but something a client needs is missing"],
      ["manual", "No OAuth discovery: a user has to obtain and paste a credential"],
    ];
    const gapLabels: Record<string, string> = {
      "no-challenge": "The 401 response does not point to resource metadata",
      "no-resource-metadata": "No protected resource metadata (RFC 9728)",
      "no-issuer-metadata": "The authorization server does not describe itself",
      "no-pkce": "PKCE with S256 is not advertised",
      "no-registration": "No client ID metadata documents and no dynamic registration",
    };
    const gaps = new Map<string, number>();
    for (const r of locked) for (const g of r.authGaps ?? []) gaps.set(g, (gaps.get(g) ?? 0) + 1);
    out.push("## Signing in");
    out.push("");
    out.push(
      `${num(locked.length)} servers asked for credentials. For each, the census read the public OAuth discovery documents to see whether an MCP client could start a sign-in without manual setup. No sign-in was attempted.`,
    );
    out.push("");
    out.push(
      table(
        ["Outcome", "Servers", "Share"],
        kinds.map(([kind, label]) => {
          const n = locked.filter((r) => r.auth === kind).length;
          return [label, num(n), pct(n, locked.length)];
        }),
      ),
    );
    if (gaps.size > 0) {
      out.push("");
      out.push(
        table(
          ["What is missing", "Servers", "Share"],
          [...gaps.entries()].sort((x, y) => y[1] - x[1]).map(([g, n]) => [gapLabels[g] ?? g, num(n), pct(n, locked.length)]),
        ),
      );
    }
    out.push("");
  }
  out.push("## Transport");
  out.push("");
  out.push(
    table(
      ["Transport", "Servers", "Share"],
      [...transports.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => [t, num(n), pct(n, ok.length)]),
    ),
  );
  out.push("");
  out.push("## Who publishes the servers");
  out.push("");
  const groups = new Map<string, number>();
  for (const r of rows) groups.set(hostGroup(r.host), (groups.get(hostGroup(r.host)) ?? 0) + 1);
  const topGroups = [...groups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const topShare = topGroups.reduce((sum, [, n]) => sum + n, 0);
  out.push(
    `The ten largest host groups account for ${num(topShare)} of the ${num(rows.length)} remote servers (${pct(topShare, rows.length)}). Some are hosting platforms shared by many authors; others are a single publisher listing many servers.`,
  );
  out.push("");
  out.push(table(["Host group", "Servers", "Share"], topGroups.map(([g, n]) => [`\`${g}\``, num(n), pct(n, rows.length)])));
  out.push("");
  out.push("## Method and limits");
  out.push("");
  out.push(
    [
      "- One connection attempt per server from a single location; a server that was down at that moment counts as unreachable.",
      "- The run contacts many servers on the same host in a short time, so some rate limits are caused by the census itself.",
      "- Failed connections are sorted into outcomes from their error text, which is approximate.",
      "- Only the first remote endpoint of each server's latest active version was tried.",
      "- Servers that need sign-in could not be graded, so the grades describe open servers only.",
      "- Servers distributed only as packages (npm, PyPI, Docker) are not in this run.",
      "- Token counts are estimates (characters / 3.5).",
      "- Reproduce with `pnpm census` in the [mcpx](https://github.com/sameenchand/mcpx) repository. Per-server rows are in `census/data/latest.json.gz`.",
    ].join("\n"),
  );
  out.push("");
  return out.join("\n");
}

if (process.argv[1]?.endsWith("report.ts")) {
  const input = resolve(process.argv[2] ?? "census/data/latest.json.gz");
  const data = readJson<Data>(input);
  const output = resolve("census/REPORT.md");
  writeFileSync(output, buildReport(data));
  process.stderr.write(`wrote ${output}\n`);
}
