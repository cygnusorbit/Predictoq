import { existsSync } from "node:fs";
import { eq } from "drizzle-orm";
import { createEiaCollector } from "../src/lib/collectors/eia";
import { closeDb, getDb } from "../src/lib/db/client";
import { series, sources } from "../src/lib/db/schema";
import { EIA_FUTURES_LABELS, EIA_FUTURES_SERIES, EIA_FUTURES_SOURCE } from "../src/lib/seriesConfig";
import { bulkAddObservations, registerSource } from "../src/lib/store";

/**
 * Research-only import of EIA futures history (contracts 1 and 2 for WTI crude and natural gas, 1983 to 2024-04-05).
 * Registers its own source and series, so nothing here reaches the Data Library list or the daily run.
 * Safe to run again: rows already stored are skipped. Needs EIA_API_KEY.
 * Usage: npm run backfill-futures [startYear]   (default 1986)
 */
if (existsSync(".env")) process.loadEnvFile(".env");

const apiKey = process.env.EIA_API_KEY;
if (!apiKey) throw new Error("EIA_API_KEY is not set");
const startYear = Number(process.argv[2] ?? 1986);
if (!Number.isInteger(startYear) || startYear < 1983 || startYear > 2024) throw new Error("startYear must be a whole number from 1983 to 2024");

await registerSource(EIA_FUTURES_SOURCE);
const db = getDb();
const [source] = await db.select().from(sources).where(eq(sources.code, EIA_FUTURES_SOURCE.code)).limit(1);
if (!source) throw new Error("eia_futures source was not saved");
for (const [code, label] of Object.entries(EIA_FUTURES_LABELS)) {
  await db
    .insert(series)
    .values({ code, name: label.name, unit: label.unit, marketTimezone: label.marketTimezone, sourceId: source.id })
    .onDuplicateKeyUpdate({ set: { name: label.name, unit: label.unit, marketTimezone: label.marketTimezone } });
}

let failed = false;
for (const [code, cfg] of Object.entries(EIA_FUTURES_SERIES)) {
  try {
    // Each series is fetched on its own so a failure names the series.
    const collector = createEiaCollector({ apiKey, seriesMap: { [code]: cfg }, startDate: `${startYear}-01-01` });
    const rows = (await collector.collect(new Date())).map((r) => ({ ...r, sourceCode: EIA_FUTURES_SOURCE.code }));
    const added = await bulkAddObservations(rows);
    const dates = rows.map((r) => r.obsDate).sort();
    console.log(`${code}: ${rows.length} rows fetched, ${added} added${dates[0] ? `, ${dates[0]} to ${dates[dates.length - 1]}` : ""}`);
    if (rows.length === 0) failed = true;
  } catch (err) {
    failed = true;
    console.log(`${code}: FAILED - ${err instanceof Error ? err.message : "unknown error"}`);
  }
}
await closeDb();
process.exit(failed ? 1 : 0);
