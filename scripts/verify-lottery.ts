import { existsSync, readFileSync } from "node:fs";
import { normalize4d, normalizeAll, normalizeThai, normalizeToto, type DrawInput, type ClassicGameCode, type FourDRaw, type ThaiRaw, type TotoRaw } from "../src/lib/lottery/normalize";
import { groupByGame, magnumPasses, normalizeMagnumAll, verifyMagnumGame, type MagnumRaw } from "../src/lib/lottery/magnum";
import { passes, verifyGame } from "../src/lib/lottery/verify";

/**
 * Verifies the collected lottery files (no database needed): npm run verify-lottery
 * Prints, per game, each check, the unusual gaps and the draws to check by hand against the official page.
 */
const DIR = ".patch-backups";
const files: Array<{ code: ClassicGameCode; file: string; run: (rows: unknown[]) => { draws: DrawInput[]; errors: string[] } }> = [
  { code: "sg_toto", file: "singapore-toto.json", run: (r) => normalizeAll(r as TotoRaw[], normalizeToto) },
  { code: "sg_4d", file: "singapore-4d.json", run: (r) => normalizeAll(r as FourDRaw[], normalize4d) },
  { code: "th_glo", file: "thailand-draws.json", run: (r) => normalizeAll(r as ThaiRaw[], normalizeThai) },
];

let failed = false;
for (const f of files) {
  const path = `${DIR}/${f.file}`;
  if (!existsSync(path)) { console.log(`${f.code}: ${path} is missing`); failed = true; continue; }
  const { draws, errors } = f.run(JSON.parse(readFileSync(path, "utf8")) as unknown[]);
  const v = verifyGame(f.code, draws.map((d) => ({ drawKey: d.drawKey, drawDate: d.drawDate, results: d.results })));
  console.log(`\n== ${f.code}: ${v.draws} draws, ${v.from} to ${v.to}`);
  console.log(`   ${v.source}`);
  if (errors.length > 0) { failed = true; console.log(`   REJECTED by the importer: ${errors.length}, first: ${errors[0]}`); }
  for (const c of v.checks) console.log(`   [${c.ok ? "ok" : "CHECK"}] ${c.name}: ${c.detail}`);
  for (const g of v.gaps) console.log(`   gap: ${g.from} -> ${g.to} (${g.days} days)`);
  console.log(`   Check by hand against the official page: ${v.handCheck.map((d) => `${d.drawKey} (${d.drawDate})`).join(", ")}`);
  if (!passes(v)) failed = true;
}
// Magnum 4D (Malaysia) is optional until its file has been collected.
const magnumPath = `${DIR}/magnum-draws.json`;
if (existsSync(magnumPath)) {
  const { draws, errors } = normalizeMagnumAll(JSON.parse(readFileSync(magnumPath, "utf8")) as MagnumRaw[]);
  if (errors.length > 0) {
    failed = true;
    console.log(`\n== Magnum: REJECTED by the importer: ${errors.length}, first: ${errors[0]}`);
  }
  for (const [code, list] of groupByGame(draws)) {
    const v = verifyMagnumGame(code, list);
    console.log(`\n== ${code}: ${v.draws} draws, ${v.from} to ${v.to}`);
    console.log(`   ${v.source}`);
    for (const c of v.checks) console.log(`   [${c.ok ? "ok" : "CHECK"}] ${c.name}: ${c.detail}`);
    for (const g of v.gaps) console.log(`   gap: ${g.from} -> ${g.to} (${g.days} days)`);
    for (const n of v.numberNotes) console.log(`   note: draw numbers ${n}`);
    console.log(`   Check by hand against the official page: ${v.handCheck.map((d) => `${d.drawKey} (${d.drawDate})`).join(", ")}`);
    if (!magnumPasses(v)) failed = true;
  }
} else {
  console.log("\nmy_magnum_*: .patch-backups/magnum-draws.json not found, skipped (run .patch-backups/collect-magnum.mjs first).");
}
console.log(failed ? "\nVerification: problems found." : "\nVerification: every check passed. Gaps above, if any, need a look at the official calendar.");
process.exit(failed ? 1 : 0);
