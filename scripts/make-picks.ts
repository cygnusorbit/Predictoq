import { existsSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { loadPickSettings } from "../src/lib/lottery/picksJob";
import { lockTotoPicks, scoreTotoPicks } from "../src/lib/lottery/picksStore";

/**
 * Locks data-only TOTO lists for the next draws, then scores earlier lists against stored results.
 * Usage: npm run make-picks [-- --draws 2 --sets 3]
 * Without flags it uses the admin settings (Settings > Lottery picks). It always runs, whatever the schedule says;
 * the schedule only controls the daily job. Safe to run as often as you like: a draw that already has lists is left alone,
 * and a list is never edited after it is locked.
 */
if (existsSync(".env")) process.loadEnvFile(".env");

function numberArg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = Number(process.argv[i + 1]);
  if (!Number.isInteger(v) || v < 1 || v > 10) throw new Error(`--${name} must be a whole number from 1 to 10`);
  return v;
}

try {
  const s = await loadPickSettings();
  const draws = numberArg("draws", Number(s["lottery.picksDraws"] ?? "2"));
  const sets = numberArg("sets", Number(s["lottery.picksSets"] ?? "3"));
  const scored = await scoreTotoPicks();
  console.log(`Scored ${scored} earlier list${scored === 1 ? "" : "s"} against stored results.`);
  const report = await lockTotoPicks({ draws, sets });
  console.log(`Locked ${sets} list${sets === 1 ? "" : "s"} per draw for: ${report.locked.join(", ") || "none"}.`);
  if (report.alreadyLocked.length > 0) console.log(`Already locked, left alone: ${report.alreadyLocked.join(", ")}.`);
} finally {
  await closeDb();
}
