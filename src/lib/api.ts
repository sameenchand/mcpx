/** Client for the hosted MCP Playground API. Used with --remote and by `mcpx grade`. */

import type { HealthResult, InspectResult, LintResult } from "./types.js";

const BASE = "https://www.mcpplayground.tech/api/v1";

async function get<T>(path: string, url: string): Promise<T> {
  const encoded = encodeURIComponent(url);
  const res = await fetch(`${BASE}/${path}?url=${encoded}`);
  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export async function lint(url: string): Promise<LintResult> {
  return get<LintResult>("lint", url);
}

export async function inspect(url: string): Promise<InspectResult> {
  return get<InspectResult>("inspect", url);
}

export async function health(url: string): Promise<HealthResult> {
  return get<HealthResult>("health", url);
}

export interface CensusServer {
  name: string;
  host: string;
  status: string;
  grade?: string;
  score?: number;
  tools?: number;
  tokens?: number;
  rules?: Record<string, number>;
}

export interface CensusLookup {
  server: CensusServer;
  history: Array<{ date: string; score: number | null; grade: string | null }>;
  generatedAt: string;
}

/** A server's result from the weekly registry census, or null when it is not in it. */
export async function censusLookup(name: string): Promise<CensusLookup | null> {
  const res = await fetch(`${BASE}/census?name=${encodeURIComponent(name)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API error ${res.status}: ${res.statusText}`);
  const body = (await res.json()) as Partial<CensusLookup>;
  return { server: body.server!, history: body.history ?? [], generatedAt: body.generatedAt ?? "" };
}

/** Registry names that contain the text, best graded first. */
export async function censusSearch(text: string, limit = 5): Promise<string[]> {
  const res = await fetch(`${BASE}/census?q=${encodeURIComponent(text)}&limit=${limit}`);
  if (!res.ok) return [];
  const body = (await res.json()) as { servers?: Array<{ name: string }> };
  return (body.servers ?? []).map((s) => s.name);
}

export const SITE = BASE.replace(/\/api\/v1$/, "");
