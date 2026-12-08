import { existsSync, writeFileSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { asOf } from "../src/lib/store";
import { checkFutures, formatCheckReport } from "../src/scanner/futuresChecks";
import type { Point } from "../src/scanner/types";

/**
 * Data checks on the stored research futures history. Read-only. Writes .patch-backups/futures-checks-DATE.txt.
 * Usage: npm run check-futures
 */
if (existsSync(".env")) process.loadEnvFile(".env");

const load = async (code: string): Promise<Point[]> => (await asOf(code, new Date().toISOString())).map((r) => ({ date: r.obsDate, value: r.value }));

const pairs = [
  { market: "WTI crude", c1: "FUT_WTI_C1", c2: "FUT_WTI_C2", spot: "WTI_SPOT" },
  { market: "Natural gas", c1: "FUT_HH_C1", c2: "FUT_HH_C2", spot: "HENRY_HUB_SPOT" },
];
const out: string[] = [];
let allPassed = true;
for (const p of pairs) {
  const report = checkFutures(p.market, await load(p.c1), await load(p.c2), await load(p.spot));
  allPassed = allPassed && report.passed;
  out.push(formatCheckReport(report));
}
await closeDb();
const text = out.join("\n\n");
console.log(text);
writeFileSync(`.patch-backups/futures-checks-${new Date().toISOString().slice(0, 10)}.txt`, text + "\n");
process.exit(allPassed ? 0 : 1);
