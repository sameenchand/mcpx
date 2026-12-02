/**
 * Keeps every server's score from each census run, so a server's trend and
 * the week's biggest changes can be shown.
 *
 *   pnpm census:history     add census/data/latest.json.gz to the history
 *
 * Only runs graded with the current scoring belong here: scores from an
 * older formula would look like changes that never happened.
 */

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import "./define.js";
import { readJson, writeJson, type CensusRow } from "./census.js";

/** Runs kept. A year of weekly runs. */
export const MAX_RUNS = 52;

export interface CensusHistory {
  /** Date of each run, oldest first (YYYY-MM-DD). */
  runs: string[];
  /** Each server's score in each run, aligned with `runs`. Null when it was not graded. */
  scores: Record<string, Array<number | null>>;
}

interface Snapshot {
  generatedAt: string;
  rows: CensusRow[];
}

/** Adds a run to the history, replacing a run from the same day. Does not modify its input. */
export function appendRun(history: CensusHistory | null, snapshot: Snapshot): CensusHistory {
  const date = snapshot.generatedAt.slice(0, 10);
  const previous = history ?? { runs: [], scores: {} };

  // A second run on the same day replaces the first
  const sameDay = previous.runs.at(-1) === date;
  const keptRuns = sameDay ? previous.runs.slice(0, -1) : previous.runs;
  const drop = Math.max(0, keptRuns.length + 1 - MAX_RUNS);
  const runs = [...keptRuns.slice(drop), date];

  const current = new Map<string, number | null>();
  for (const row of snapshot.rows) {
    current.set(row.name, row.status === "ok" && typeof row.score === "number" ? row.score : null);
  }

  const scores: CensusHistory["scores"] = {};
  const names = new Set([...Object.keys(previous.scores), ...current.keys()]);
  for (const name of names) {
    const past = previous.scores[name] ?? new Array<number | null>(previous.runs.length).fill(null);
    const kept = (sameDay ? past.slice(0, -1) : past).slice(drop);
    const series = [...kept, current.get(name) ?? null];
    // Servers that have not been graded in any kept run are left out
    if (series.some((score) => score !== null)) scores[name] = series;
  }

  return { runs, scores };
}

function main(): void {
  const latest = resolve(import.meta.dirname, "data/latest.json.gz");
  const path = resolve(import.meta.dirname, "data/history.json.gz");
  const history = existsSync(path) ? readJson<CensusHistory>(path) : null;
  const next = appendRun(history, readJson<Snapshot>(latest));
  writeJson(path, next);
  console.log(`History has ${next.runs.length} runs and ${Object.keys(next.scores).length.toLocaleString("en-US")} servers`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
