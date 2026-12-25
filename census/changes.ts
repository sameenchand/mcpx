/**
 * Compares two census runs and records what each server changed: tools
 * added, removed or rewritten, and servers that started or stopped asking
 * for credentials.
 *
 *   pnpm census:changes --from <older fingerprints.json.gz>
 *
 * The fingerprints are too large to commit every week, so the census workflow
 * keeps the latest file as an asset of the "census-state" release. Without an
 * older file, the run is a baseline and nothing is recorded.
 */

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import "./define.js";
import { readJson, writeJson } from "./census.js";
import type { Fingerprints } from "./fingerprint.js";

/** Runs kept in the change log. */
export const MAX_CHANGE_RUNS = 12;
/** Tool names listed per kind of change; the counts are always complete. */
export const MAX_NAMES = 12;

export interface ServerChange {
  name: string;
  /** Tool names, at most MAX_NAMES of each. */
  added?: string[];
  removed?: string[];
  /** Tools whose description changed. */
  reworded?: string[];
  /** Tools whose input schema changed. */
  reshaped?: string[];
  /** Full counts, in the order added, removed, reworded, reshaped. */
  counts: [number, number, number, number];
  /** Added tools whose name suggests they act on something: run, delete, send, pay. */
  acts?: string[];
  /** Server-reported version before and after. Equal when tools changed without a new version. */
  version?: [string | null, string | null];
  /** "opened": answers without credentials now. "closed": asks for credentials now. */
  access?: "opened" | "closed";
}

export interface ChangeRun {
  date: string;
  /** Date of the run it was compared with. */
  from: string;
  /** Servers graded in both runs. */
  compared: number;
  /** Servers with at least one tool change. */
  changed: number;
  /** Of those, servers that reported the same version before and after. */
  sameVersion: number;
  opened: number;
  closed: number;
}

export interface ChangeLog {
  /** Oldest first. */
  runs: ChangeRun[];
  /** Changes found in each run, keyed by its date. */
  changes: Record<string, ServerChange[]>;
}

const ACTS = /(^|[^a-z])(exec|execute|run|shell|command|eval|delete|remove|drop|destroy|purge|wipe|write|overwrite|send|post|publish|transfer|withdraw|pay|purchase|buy|deploy|install|grant|revoke)([^a-z]|$)/i;

/** Splits camelCase so the word test sees "deleteUser" as "delete User". */
export function namesAction(tool: string): boolean {
  return ACTS.test(tool.replace(/([a-z0-9])([A-Z])/g, "$1 $2"));
}

const firstFew = (names: string[]): string[] => names.sort().slice(0, MAX_NAMES);

export function diffRuns(older: Fingerprints, newer: Fingerprints): { run: ChangeRun; changes: ServerChange[] } {
  const changes: ServerChange[] = [];
  let compared = 0;
  let changed = 0;
  let sameVersion = 0;
  let opened = 0;
  let closed = 0;

  for (const [name, now] of Object.entries(newer.servers)) {
    const before = older.servers[name];
    if (!before) {
      if (older.status[name] === "auth-required") {
        opened++;
        changes.push({ name, counts: [0, 0, 0, 0], access: "opened" });
      }
      continue;
    }
    compared++;

    const added: string[] = [];
    const removed: string[] = [];
    const reworded: string[] = [];
    const reshaped: string[] = [];
    for (const [tool, print] of Object.entries(now.t)) {
      const old = before.t[tool];
      if (old === undefined) added.push(tool);
      else if (old !== print) {
        if (old.slice(0, 4) !== print.slice(0, 4)) reworded.push(tool);
        if (old.slice(4) !== print.slice(4)) reshaped.push(tool);
      }
    }
    for (const tool of Object.keys(before.t)) if (!(tool in now.t)) removed.push(tool);

    if (added.length + removed.length + reworded.length + reshaped.length === 0) continue;
    changed++;
    const version: [string | null, string | null] = [before.v ?? null, now.v ?? null];
    if (version[0] !== null && version[0] === version[1]) sameVersion++;

    const change: ServerChange = {
      name,
      counts: [added.length, removed.length, reworded.length, reshaped.length],
      version,
    };
    const acts = added.filter(namesAction);
    if (added.length) change.added = firstFew(added);
    if (removed.length) change.removed = firstFew(removed);
    if (reworded.length) change.reworded = firstFew(reworded);
    if (reshaped.length) change.reshaped = firstFew(reshaped);
    if (acts.length) change.acts = firstFew(acts);
    changes.push(change);
  }

  for (const name of Object.keys(older.servers)) {
    if (newer.status[name] === "auth-required") {
      closed++;
      changes.push({ name, counts: [0, 0, 0, 0], access: "closed" });
    }
  }

  changes.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return {
    run: {
      date: newer.generatedAt.slice(0, 10),
      from: older.generatedAt.slice(0, 10),
      compared,
      changed,
      sameVersion,
      opened,
      closed,
    },
    changes,
  };
}

/** Adds a comparison to the log, replacing one for the same date. Does not modify its input. */
export function appendChanges(log: ChangeLog | null, run: ChangeRun, changes: ServerChange[]): ChangeLog {
  const runs = [...(log?.runs ?? []).filter((r) => r.date !== run.date), run].slice(-MAX_CHANGE_RUNS);
  const kept: ChangeLog["changes"] = {};
  for (const r of runs) kept[r.date] = r.date === run.date ? changes : (log?.changes[r.date] ?? []);
  return { runs, changes: kept };
}

function main(): void {
  const data = resolve(import.meta.dirname, "data");
  const newer = readJson<Fingerprints>(resolve(data, "fingerprints.json.gz"));
  const at = process.argv.indexOf("--from");
  const from = at > 0 ? process.argv[at + 1] : undefined;
  const older = from && existsSync(from) ? readJson<Fingerprints>(from) : null;
  if (!older) {
    console.log("No earlier fingerprints to compare with. This run is the baseline.");
    return;
  }
  if (older.generatedAt.slice(0, 10) === newer.generatedAt.slice(0, 10)) {
    console.log("The earlier fingerprints are from the same day. Nothing to compare.");
    return;
  }

  const path = resolve(data, "changes.json.gz");
  const { run, changes } = diffRuns(older, newer);
  const log = appendChanges(existsSync(path) ? readJson<ChangeLog>(path) : null, run, changes);
  writeJson(path, log);
  const n = (x: number) => x.toLocaleString("en-US");
  console.log(
    `${n(run.changed)} of ${n(run.compared)} servers changed their tools since ${run.from} ` +
      `(${n(run.sameVersion)} without a new version). ${n(run.opened)} stopped asking for credentials, ${n(run.closed)} started.`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
