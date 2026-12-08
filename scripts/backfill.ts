import { existsSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { createCftcCollector } from "../src/lib/collectors/cftc";
import { createEiaCollector } from "../src/lib/collectors/eia";
import { createMarsCollector } from "../src/lib/collectors/mars";
import { createNassCollector } from "../src/lib/collectors/nass";
import { CFTC_SERIES, EIA_SERIES, MARS_SERIES, NASS_SERIES } from "../src/lib/seriesConfig";
import { bulkAddObservations } from "../src/lib/store";

/**
 * One-time history import (about 10 years). Safe to run again: rows already stored are skipped.
 * Usage: npm run backfill [years]   (default 10). Needs EIA_API_KEY, NASS_API_KEY and MARS_API_KEY (USDA AMS keeps about 6 years in this report) in the environment.
 */
if (existsSync(".env")) process.loadEnvFile(".env");

const years = Number(process.argv[2] ?? 10);
if (!Number.isInteger(years) || years < 1 || years > 50) throw new Error("years must be a whole number from 1 to 50");

const now = new Date();
const startDate = `${now.getUTCFullYear() - years}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;

const collectors = [
  ...(process.env.EIA_API_KEY ? [createEiaCollector({ apiKey: process.env.EIA_API_KEY, seriesMap: EIA_SERIES, startDate })] : []),
  ...(process.env.NASS_API_KEY ? [createNassCollector({ apiKey: process.env.NASS_API_KEY, seriesMap: NASS_SERIES, years: years + 1 })] : []),
  ...(process.env.MARS_API_KEY ? [createMarsCollector({ apiKey: process.env.MARS_API_KEY, seriesMap: MARS_SERIES, lookbackDays: Math.min(years, 7) * 366 })] : []), // this report only holds about 6 years
  createCftcCollector({ seriesMap: CFTC_SERIES, lookbackDays: years * 366 }),
];

let failed = false;
for (const c of collectors) {
  try {
    const rows = await c.collect(now);
    const added = await bulkAddObservations(rows);
    console.log(`${c.code}: ${rows.length} rows fetched, ${added} added`);
  } catch (err) {
    failed = true;
    console.log(`${c.code}: FAILED - ${err instanceof Error ? err.message : "unknown error"}`);
  }
}
await closeDb();
process.exit(failed ? 1 : 0);
