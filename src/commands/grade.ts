import ora from "ora";
import chalk from "chalk";
import { SITE, censusLookup, censusSearch, type CensusLookup } from "../lib/api.js";
import { EXIT } from "../lib/exit-codes.js";

interface GradeOptions {
  minGrade?: string;
  format?: "json";
}

const ORDER = ["A", "B", "C", "D", "F"];

const COLOR: Record<string, (s: string) => string> = {
  A: chalk.green,
  B: chalk.blue,
  C: chalk.yellow,
  D: chalk.hex("#ff8800"),
  F: chalk.red,
};

function paint(grade: string | null | undefined): string {
  if (!grade) return chalk.dim("–");
  return (COLOR[grade] ?? chalk.white)(grade);
}

function print(found: CensusLookup): void {
  const { server, history, generatedAt } = found;
  const page = `${SITE}/server/${encodeURIComponent(server.name)}`;

  console.log("");
  console.log(chalk.bold(`  ${server.name}`));
  console.log(chalk.dim("  ─────────────────────────────────────────"));

  if (server.status !== "ok" || !server.grade) {
    console.log(`  Not graded in the census: ${server.status}.`);
  } else {
    console.log(`  Grade  : ${chalk.bold(paint(server.grade))}   ·  Score: ${server.score}/100`);
    console.log(`  Tools  : ${server.tools ?? 0}  ·  Context cost: ~${(server.tokens ?? 0).toLocaleString("en-US")} tokens`);

    const rules = Object.entries(server.rules ?? {}).sort((a, b) => b[1] - a[1]);
    if (rules.length > 0) {
      console.log("");
      for (const [rule, count] of rules) console.log(`  ${chalk.dim("•")} ${rule} ${chalk.dim(`×${count}`)}`);
    }

    const graded = history.filter((h) => h.score !== null);
    if (graded.length > 1) {
      console.log("");
      console.log(`  History: ${history.map((h) => `${h.date.slice(5)} ${paint(h.grade)}`).join(chalk.dim("  →  "))}`);
    }
  }

  console.log("");
  console.log(chalk.dim(`  Census of ${generatedAt.slice(0, 10)} · ${page}`));
  console.log("");
}

export async function runGrade(name: string, opts: GradeOptions): Promise<void> {
  const spinner = opts.format === "json" ? null : ora("Looking up the census…").start();

  let found: CensusLookup | null;
  try {
    found = await censusLookup(name);
  } catch (err) {
    spinner?.fail(chalk.red("Could not reach the census"));
    console.error(chalk.red(`  Error: ${err instanceof Error ? err.message : String(err)}`));
    process.exit(EXIT.ERROR);
  }

  if (!found) {
    const suggestions = await censusSearch(name).catch(() => []);
    spinner?.fail(`"${name}" is not in the census.`);
    if (opts.format === "json") {
      console.log(JSON.stringify({ found: false, name, suggestions }, null, 2));
    } else if (suggestions.length > 0) {
      console.error(`  Did you mean:\n${suggestions.map((s) => `    ${s}`).join("\n")}`);
    } else {
      console.error("  Use the registry name, for example io.github.owner/server, or grade an endpoint with mcpx lint <url>.");
    }
    process.exit(EXIT.ERROR);
  }

  spinner?.stop();
  if (opts.format === "json") console.log(JSON.stringify({ found: true, ...found }, null, 2));
  else print(found);

  if (opts.minGrade) {
    const grade = found.server.grade;
    const below = !grade || ORDER.indexOf(grade) > ORDER.indexOf(opts.minGrade);
    if (below) {
      if (opts.format !== "json") console.error(chalk.red(`  ✖ Grade ${grade ?? "none"} is below ${opts.minGrade}`));
      process.exit(EXIT.FAIL);
    }
  }
  process.exit(EXIT.PASS);
}
