import { existsSync, readFileSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import {
  normalize4d,
  normalizeAll,
  normalizeThai,
  normalizeToto,
  type DrawInput,
  type FourDRaw,
  type ThaiRaw,
  type TotoRaw,
} from "../src/lib/lottery/normalize";
import { normalizeMagnumAll, type MagnumRaw } from "../src/lib/lottery/magnum";
import { addLotteryDraws, lotteryCounts } from "../src/lib/lottery/store";

/**
 * Imports the collected lottery files into the database.
 * Usage: npm run import-lottery [-- --dry]    (--dry checks the files only, no database needed)
 * Files are read from .patch-backups: singapore-toto.json, singapore-4d.json, thailand-draws.json.
 * Safe to run again: stored draws are skipped, and a stored draw that disagrees is reported, never overwritten.
 */
if (existsSync(".env")) process.loadEnvFile(".env");
const dry = process.argv.includes("--dry");
const DIR = ".patch-backups";

function load<T>(file: string): T[] {
  const path = `${DIR}/${file}`;
  if (!existsSync(path)) throw new Error(`Missing ${path}. Run its collector first.`);
  const data = JSON.parse(readFileSync(path, "utf8")) as unknown;
  if (!Array.isArray(data)) throw new Error(`${path} is not a list`);
  return data as T[];
}

const batches = [
  { label: "Singapore TOTO", file: "singapore-toto.json", run: normalizeAll<TotoRaw>(load<TotoRaw>("singapore-toto.json"), normalizeToto) },
  { label: "Singapore 4D", file: "singapore-4d.json", run: normalizeAll<FourDRaw>(load<FourDRaw>("singapore-4d.json"), normalize4d) },
  { label: "Thailand GLO", file: "thailand-draws.json", run: normalizeAll<ThaiRaw>(load<ThaiRaw>("thailand-draws.json"), normalizeThai) },
];
// Magnum 4D (Malaysia) is optional: it is imported once .patch-backups/collect-magnum.mjs has produced its file.
if (existsSync(`${DIR}/magnum-draws.json`)) {
  batches.push({ label: "Malaysia Magnum (4D, Life, Powerball)", file: "magnum-draws.json", run: normalizeMagnumAll(load<MagnumRaw>("magnum-draws.json")) });
} else {
  console.log("Malaysia Magnum: magnum-draws.json not found, skipped (run .patch-backups/collect-magnum.mjs first).");
}

let failed = false;
const all: DrawInput[] = [];
for (const b of batches) {
  const dates = b.run.draws.map((d) => d.drawDate).sort();
  console.log(`${b.label}: ${b.run.draws.length} draws pass checks (${dates[0] ?? "-"} to ${dates[dates.length - 1] ?? "-"})`);
  for (const e of b.run.errors) console.log(`  REJECTED: ${e}`);
  if (b.run.errors.length > 0) failed = true;
  all.push(...b.run.draws);
}

if (dry) {
  console.log(failed ? "Dry run: problems found, nothing imported." : "Dry run: all files pass. Nothing was written.");
  process.exit(failed ? 1 : 0);
}
if (failed) {
  console.log("Not importing: fix the rejected draws first.");
  process.exit(1);
}

const report = await addLotteryDraws(all);
console.log(`Imported: ${report.added} added, ${report.skipped} already stored.`);
if (report.conflicts.length > 0) {
  failed = true;
  console.log(`CONFLICT (stored copy differs, not changed): ${report.conflicts.join(", ")}`);
}
console.log("Stored now:");
const expected = new Map<string, number>();
for (const d of all) expected.set(d.gameCode, (expected.get(d.gameCode) ?? 0) + 1);
for (const c of await lotteryCounts()) {
  const want = expected.get(c.code);
  const ok = want === undefined || c.draws >= want;
  if (!ok) failed = true;
  console.log(`  ${c.code}: ${c.draws} draws, ${c.results} results, ${c.first ?? "-"} to ${c.last ?? "-"}${ok ? "" : `  MISSING (file has ${want})`}`);
}
await closeDb();
process.exit(failed ? 1 : 0);
