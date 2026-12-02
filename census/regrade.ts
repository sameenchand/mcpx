/**
 * Applies the context-cost rule to the rows of an existing census, so a
 * change to its thresholds does not need every server contacted again.
 * The rule depends only on a row's token count, which the census stores.
 *
 *   pnpm census:regrade
 */

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import "./define.js";
import { readJson, type CensusRow } from "./census.js";
import { CONTEXT_COST_RULE, contextCostTier } from "../src/lib/linter.js";

const GRADE_F_RULE = "server-grade-f";

function gradeOf(score: number): string {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}

/** Returns the row as the linter would grade it today. Safe to run twice. */
export function regradeRow(row: CensusRow): CensusRow {
  if (row.status !== "ok") return row;

  const rules = { ...(row.rules ?? {}) };
  if (rules[CONTEXT_COST_RULE]) return row;

  const tier = contextCostTier(row.tokens ?? 0);
  if (!tier) return row;

  let errors = row.errors ?? 0;
  let warnings = row.warnings ?? 0;
  rules[CONTEXT_COST_RULE] = 1;

  if (tier.severity === "error") {
    errors += 1;
    // The grade-F marker only exists when nothing else explains the F
    if (rules[GRADE_F_RULE]) {
      delete rules[GRADE_F_RULE];
      errors -= 1;
    }
  } else {
    warnings += 1;
  }

  const score = Math.min(row.score ?? 0, tier.maxScore);
  return { ...row, score, grade: gradeOf(score), errors, warnings, rules };
}

function main(): void {
  const path = resolve(import.meta.dirname, "data/latest.json.gz");
  const data = readJson<{ rows: CensusRow[] }>(path);

  let changed = 0;
  let regraded = 0;
  const rows = data.rows.map((row) => {
    const next = regradeRow(row);
    if (next !== row) changed += 1;
    if (next.grade !== row.grade) regraded += 1;
    return next;
  });

  writeFileSync(path, gzipSync(JSON.stringify({ ...data, rows })));
  console.log(`${changed} rows updated, ${regraded} changed grade`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
