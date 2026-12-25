/**
 * A compact fingerprint of what a server advertised in one census run, so the
 * next run can tell which tools were added, removed or changed without
 * keeping every definition.
 */

import { createHash } from "node:crypto";
import type { InspectResult } from "../src/lib/types.js";

export interface ServerPrint {
  /** Version the server reported about itself. */
  v?: string;
  /**
   * Tool name -> eight characters: four for the description, four for the
   * input schema. Two prints of one tool differ where the tool changed.
   */
  t: Record<string, string>;
}

export interface Fingerprints {
  generatedAt: string;
  /** Outcome of contacting each server that was not graded, such as "auth-required". */
  status: Record<string, string>;
  /** Fingerprint of each graded server. */
  servers: Record<string, ServerPrint>;
}

/** JSON with object keys in a fixed order, so equal values give equal text. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function short(text: string): string {
  return createHash("sha256").update(text).digest("base64url").slice(0, 4);
}

export function printOf(result: InspectResult): ServerPrint {
  const t: Record<string, string> = {};
  for (const tool of result.tools) {
    // A duplicate name keeps its first definition, the one a client would use
    if (tool.name in t) continue;
    t[tool.name] = short(tool.description ?? "") + short(canonical(tool.inputSchema ?? {}));
  }
  const print: ServerPrint = { t };
  if (result.serverInfo.version) print.v = result.serverInfo.version;
  return print;
}
