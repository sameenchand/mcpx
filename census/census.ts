/**
 * Census of the official MCP registry.
 *
 * Connects to every remote server the registry lists, runs the same checks as
 * `mcpx lint`, and writes one JSON file with a row per server.
 *
 *   pnpm census                      fetch the registry, scan, write census/data/latest.json.gz
 *   pnpm census --input file.json    reuse a saved registry listing
 *   pnpm census --limit 50           scan only the first 50 servers
 *   pnpm census --refresh-rule sec-  re-contact servers whose saved row has a matching rule (needs --input)
 *   pnpm census --per-site 4         most servers contacted at once on one site (default 4)
 *   pnpm census --retry-minutes 60   time allowed for a second try at rate-limited servers
 *   pnpm census --debug              keep the raw error text of failed connections
 *
 * Only public metadata is read (tools/list, resources/list, prompts/list).
 * No tool is ever called and no credentials are sent.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { dirname, resolve } from "node:path";
import "./define.js";
import { ConnectError, inspectDirect } from "../src/lib/client.js";
import { lintMcpServer } from "../src/lib/linter.js";
import { isLocalUrl, parseTarget } from "../src/lib/target.js";
import type { ToolSchema } from "../src/lib/types.js";
import { probeAuth, type AuthGap, type AuthPosture } from "./auth.js";
import { printOf, type Fingerprints, type ServerPrint } from "./fingerprint.js";

const REGISTRY = "https://registry.modelcontextprotocol.io/v0/servers";
const OFFICIAL = "io.modelcontextprotocol.registry/official";

interface Remote {
  type?: string;
  url?: string;
  headers?: Array<{ name?: string; isRequired?: boolean }>;
}

interface RegistryEntry {
  server: { name: string; title?: string; version?: string; remotes?: Remote[]; packages?: unknown[] };
  _meta?: Record<string, { status?: string; isLatest?: boolean; publishedAt?: string }>;
}

export type Status =
  | "ok"
  | "auth-required"
  | "needs-config"
  | "rate-limited"
  | "protocol-error"
  | "timeout"
  | "unreachable"
  | "error";

const AUTH_RE =
  /unauth|authenticat|authoriz|api[ _-]?key|sign[ -]?in|access[ _]token|bearer|credential|payment required|forbidden|\b40[123]\b/i;
const RATE_RE = /rate[ _-]?limit|too many requests|free tier|request limit|quota|\b429\b/i;
const PROTOCOL_RE =
  /listing failed|protocol version is not supported|unexpected content type|method not found|invalid_value|invalid_union|unrecognized_keys|"expected":|"code": "custom"/i;

/**
 * Sorts a failed connection into a bucket from its error text. Servers answer
 * a missing credential or a rate limit in many ways, so those are checked first.
 */
export function classifyFailure(message: string): Status {
  if (RATE_RE.test(message)) return "rate-limited";
  if (AUTH_RE.test(message)) return "auth-required";
  if (PROTOCOL_RE.test(message)) return "protocol-error";
  return "unreachable";
}

export interface CensusRow {
  name: string;
  host: string;
  publishedAt?: string;
  status: Status;
  transport?: string;
  connectMs?: number;
  tools?: number;
  resources?: number;
  prompts?: number;
  grade?: string;
  score?: number;
  tokens?: number;
  errors?: number;
  warnings?: number;
  /** rule id -> number of times it fired */
  rules?: Record<string, number>;
  /** short reason when status is not ok */
  detail?: string;
  /**
   * How many tools carry what directory reviews ask for: a display title, an
   * explicit read-only or destructive hint, and an output schema.
   */
  hints?: { titled: number; behaviour: number; output: number };
  /** For a server that asks for credentials: whether a standard client could sign in by itself. */
  auth?: AuthPosture["kind"];
  /** What such a client would be missing. */
  authGaps?: AuthGap[];
  /** Fingerprint of the tools. Written to its own file, never with the row. */
  print?: ServerPrint;
}

/** Counts the tools that declare a title, a behaviour hint, and an output schema. */
export function countHints(tools: ToolSchema[]): { titled: number; behaviour: number; output: number } {
  let titled = 0;
  let behaviour = 0;
  let output = 0;
  for (const tool of tools) {
    const notes = tool.annotations ?? {};
    if (tool.title || typeof notes.title === "string") titled++;
    if (typeof notes.readOnlyHint === "boolean" || typeof notes.destructiveHint === "boolean") behaviour++;
    if (tool.hasOutputSchema) output++;
  }
  return { titled, behaviour, output };
}

/** Moves each row's fingerprint out of the row and into one object. */
export function takePrints(rows: CensusRow[], generatedAt: string): Fingerprints {
  const prints: Fingerprints = { generatedAt, status: {}, servers: {} };
  for (const row of rows) {
    if (row.status === "ok" && row.print) prints.servers[row.name] = row.print;
    else prints.status[row.name] = row.status;
    delete row.print;
  }
  return prints;
}

const DEBUG = process.argv.includes("--debug");

export function readJson<T>(path: string): T {
  const raw = readFileSync(path);
  return JSON.parse((path.endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8")) as T;
}

export function writeJson(path: string, value: unknown): void {
  const text = JSON.stringify(value);
  writeFileSync(path, path.endsWith(".gz") ? gzipSync(text) : text);
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function fetchRegistry(): Promise<RegistryEntry[]> {
  const all: RegistryEntry[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 2000; page++) {
    const url = `${REGISTRY}?limit=100&version=latest${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    let body: { servers: RegistryEntry[]; metadata?: { nextCursor?: string } } | undefined;
    for (let attempt = 0; attempt < 4 && !body; attempt++) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        body = (await res.json()) as typeof body;
      } catch (err) {
        if (attempt === 3) throw err;
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
    if (!body || body.servers.length === 0) break;
    all.push(...body.servers);
    cursor = body.metadata?.nextCursor;
    if (!cursor) break;
    if (page % 10 === 9) process.stderr.write(`  registry: ${all.length} entries\n`);
  }
  return all;
}

/** Latest active version of each server that has a remote endpoint. */
export function selectServers(entries: RegistryEntry[]): RegistryEntry[] {
  const seen = new Set<string>();
  const out: RegistryEntry[] = [];
  for (const e of entries) {
    const meta = e._meta?.[OFFICIAL];
    if (!meta?.isLatest || meta.status !== "active") continue;
    if (!e.server.remotes?.length) continue;
    if (seen.has(e.server.name)) continue;
    seen.add(e.server.name);
    out.push(e);
  }
  return out;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "invalid";
  }
}

export async function scanEntry(entry: RegistryEntry, timeoutMs: number): Promise<CensusRow> {
  const remote = entry.server.remotes![0]!;
  const url = remote.url ?? "";
  const base: CensusRow = {
    name: entry.server.name,
    host: hostOf(url),
    publishedAt: entry._meta?.[OFFICIAL]?.publishedAt,
    status: "error",
  };

  if (!url || /[{}]/.test(url)) return { ...base, status: "needs-config", detail: "url has placeholders" };
  if (remote.headers?.some((h) => h.isRequired)) {
    return { ...base, status: "needs-config", detail: "requires headers" };
  }
  if (!/^https?:\/\//i.test(url) || isLocalUrl(url)) {
    return { ...base, status: "needs-config", detail: "not a public http url" };
  }

  const withAuth = async (row: CensusRow): Promise<CensusRow> => {
    if (row.status !== "auth-required") return row;
    const posture = await probeAuth(url);
    return { ...row, auth: posture.kind, ...(posture.gaps.length > 0 ? { authGaps: posture.gaps } : {}) };
  };

  try {
    const result = await inspectDirect(parseTarget(url), { timeoutMs });
    const report = lintMcpServer(result);
    const rules: Record<string, number> = {};
    for (const issue of report.issues) rules[issue.rule] = (rules[issue.rule] ?? 0) + 1;
    return {
      ...base,
      status: "ok",
      transport: result.transport,
      connectMs: result.connectionTimeMs,
      tools: result.tools.length,
      resources: result.resources.length,
      prompts: result.prompts.length,
      grade: report.grade,
      score: report.score,
      tokens: report.tokenEstimate.total,
      errors: report.summary.errors,
      warnings: report.summary.warnings,
      rules,
      ...(result.tools.length > 0 ? { hints: countHints(result.tools) } : {}),
      print: printOf(result),
    };
  } catch (err) {
    if (err instanceof ConnectError) {
      if (err.code === "UNAUTHORIZED") return withAuth({ ...base, status: "auth-required" });
      if (err.code === "TIMEOUT") return { ...base, status: "timeout" };
      return withAuth({ ...base, status: classifyFailure(err.message), ...(DEBUG ? { detail: err.message.slice(0, 300) } : {}) });
    }
    return { ...base, status: "error", detail: String((err as Error)?.message ?? err).slice(0, 300) };
  }
}

/** Hosting platforms where each subdomain belongs to a different customer. */
const SHARED_HOSTING = new Set([
  "workers.dev", "pages.dev", "vercel.app", "netlify.app", "onrender.com", "railway.app",
  "fly.dev", "run.app", "herokuapp.com", "supabase.co", "deno.dev", "hf.space", "modal.run",
  "replit.app", "github.io", "ngrok-free.app", "ngrok.app", "trycloudflare.com", "apify.actor",
  "azurewebsites.net", "azurecontainerapps.io", "amazonaws.com", "glitch.me", "koyeb.app",
]);

/**
 * The site a server belongs to, so that many servers on one provider's
 * subdomains (a.example.io, b.example.io) count as one site. On a shared
 * hosting platform each customer counts as its own site.
 */
export function siteOf(host: string): string {
  const labels = host.replace(/:\d+$/, "").toLowerCase().split(".");
  if (labels.length <= 2) return labels.join(".");
  const tail = labels.slice(-2);
  // Two-level public suffixes such as co.uk and com.au
  const twoLevel = tail[1]!.length === 2 && tail[0]!.length <= 3;
  const keep = twoLevel || SHARED_HOSTING.has(tail.join(".")) ? 3 : 2;
  return labels.slice(-keep).join(".");
}

function siteOfEntry(entry: RegistryEntry): string {
  return siteOf(hostOf(entry.server.remotes?.[0]?.url ?? ""));
}

/**
 * Reorders servers so consecutive ones come from different sites. A provider
 * that publishes thousands of servers is then contacted a little at a time
 * through the run, not thousands of times in a row.
 */
export function interleaveBySite<T>(items: T[], siteOfItem: (item: T) => string): T[] {
  const bySite = new Map<string, T[]>();
  for (const item of items) {
    const site = siteOfItem(item);
    const list = bySite.get(site);
    if (list) list.push(item);
    else bySite.set(site, [item]);
  }
  const queues = [...bySite.values()];
  const out: T[] = [];
  for (let round = 0; out.length < items.length; round++) {
    for (const queue of queues) {
      if (round < queue.length) out.push(queue[round]!);
    }
  }
  return out;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

interface PoolOptions<T> {
  /** Groups items, for example by site. */
  keyOf?: (item: T) => string;
  /** Most items of one group in flight at once. */
  perKey?: number;
}

export async function pool<T, R>(
  items: T[],
  size: number,
  fn: (item: T, i: number) => Promise<R>,
  { keyOf, perKey = Infinity }: PoolOptions<T> = {},
): Promise<R[]> {
  const out = new Array<R>(items.length);
  const busy = new Map<string, number>();
  const pending = items.map((_, i) => i);

  // Takes the first waiting item whose group has room, or none
  const take = (): number | undefined => {
    const at = keyOf ? pending.findIndex((i) => (busy.get(keyOf(items[i]!)) ?? 0) < perKey) : 0;
    return at === -1 || pending.length === 0 ? undefined : pending.splice(at, 1)[0];
  };

  await Promise.all(
    Array.from({ length: size }, async () => {
      while (pending.length > 0) {
        const i = take();
        if (i === undefined) {
          await sleep(50);
          continue;
        }
        const key = keyOf?.(items[i]!);
        if (key !== undefined) busy.set(key, (busy.get(key) ?? 0) + 1);
        try {
          out[i] = await fn(items[i]!, i);
        } finally {
          if (key !== undefined) busy.set(key, busy.get(key)! - 1);
        }
      }
    }),
  );
  return out;
}

async function main() {
  const reclassify = arg("reclassify");
  if (reclassify) {
    // Re-bucket a saved run (made with --debug) without contacting anything.
    const saved = readJson<{ rows: CensusRow[] }>(reclassify);
    for (const row of saved.rows) {
      if ((row.status === "unreachable" || row.status === "error") && row.detail) row.status = classifyFailure(row.detail);
      if (row.status !== "needs-config") delete row.detail;
    }
    writeJson(reclassify, saved);
    return;
  }

  const input = arg("input");
  const output = resolve(arg("output") ?? "census/data/latest.json.gz");
  const limit = Number(arg("limit") ?? 0);
  const timeoutMs = Number(arg("timeout") ?? 15) * 1000;
  const concurrency = Number(arg("concurrency") ?? 24);

  const entries: RegistryEntry[] = input
    ? readJson<RegistryEntry[]>(input)
    : await fetchRegistry();

  const latest = new Set(
    entries.filter((e) => e._meta?.[OFFICIAL]?.isLatest && e._meta[OFFICIAL]!.status === "active").map((e) => e.server.name),
  );
  const saveRegistry = arg("save-registry");
  if (saveRegistry) writeFileSync(saveRegistry, JSON.stringify(entries));
  const refresh = arg("refresh-rule");
  if (refresh) {
    // Re-contact only the servers whose saved row has a rule with this prefix,
    // for example after a rule changed: --refresh-rule sec-
    const saved = readJson<{ rows: CensusRow[] }>(output);
    const byName = new Map(selectServers(entries).map((e) => [e.server.name, e]));
    const stale = saved.rows
      .map((row, i) => ({ row, i }))
      .filter(({ row }) => Object.keys(row.rules ?? {}).some((rule) => rule.startsWith(refresh)) && byName.has(row.name));
    process.stderr.write(`refreshing ${stale.length} servers\n`);
    await pool(stale, concurrency, async ({ row, i }) => {
      const fresh = await scanEntry(byName.get(row.name)!, timeoutMs);
      // Keep the earlier result if the server is not answering right now.
      if (fresh.status === "ok") {
        delete fresh.print;
        saved.rows[i] = fresh;
      }
    });
    writeJson(output, saved);
    return;
  }

  let servers = selectServers(entries);
  const withRemote = servers.length;
  if (limit > 0) servers = servers.slice(0, limit);
  process.stderr.write(`${latest.size} active servers in the registry, ${withRemote} with a remote endpoint, scanning ${servers.length}\n`);

  const perSite = Number(arg("per-site") ?? 4);
  servers = interleaveBySite(servers, siteOfEntry);

  let done = 0;
  const rows = await pool(
    servers,
    concurrency,
    async (entry) => {
      const row = await scanEntry(entry, timeoutMs);
      done++;
      if (done % 50 === 0) process.stderr.write(`  scanned ${done}/${servers.length}\n`);
      return row;
    },
    { keyOf: siteOfEntry, perKey: perSite },
  );

  // Servers that refused with a rate limit get one slower second attempt:
  // one request at a time per site, with a pause between them.
  const retryMinutes = Number(arg("retry-minutes") ?? 60);
  const limited = rows.map((row, i) => ({ row, i })).filter(({ row }) => row.status === "rate-limited");
  if (limited.length > 0 && retryMinutes > 0) {
    process.stderr.write(`retrying ${limited.length} rate-limited servers\n`);
    const deadline = Date.now() + retryMinutes * 60_000;
    await sleep(30_000);
    let recovered = 0;
    await pool(
      limited,
      concurrency,
      async ({ i }) => {
        if (Date.now() > deadline) return;
        const fresh = await scanEntry(servers[i]!, timeoutMs);
        if (fresh.status !== "rate-limited") {
          rows[i] = fresh;
          recovered++;
        }
        // Pause before the next request to the same site
        await sleep(5_000);
      },
      { keyOf: ({ i }) => siteOfEntry(servers[i]!), perKey: 1 },
    );
    process.stderr.write(`  ${recovered} answered on the second attempt\n`);
  }

  const generatedAt = new Date().toISOString();
  const prints = takePrints(rows, generatedAt);
  const data = {
    generatedAt,
    registry: { activeServers: latest.size, withRemote, scanned: servers.length },
    rows,
  };
  mkdirSync(dirname(output), { recursive: true });
  writeJson(output, data);
  // A trial of a few servers must not replace the full run's fingerprints
  if (limit === 0) writeJson(resolve(dirname(output), "fingerprints.json.gz"), prints);
  process.stderr.write(`wrote ${output}\n`);
}

if (process.argv[1]?.endsWith("census.ts")) {
  // Unhandled socket errors from misbehaving servers must not stop the run.
  process.on("uncaughtException", () => {});
  process.on("unhandledRejection", () => {});

  main().then(
    () => process.exit(0),
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}
