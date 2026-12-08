import { existsSync } from "node:fs";
import { closeDb, getDb } from "../src/lib/db/client";
import { series, sources } from "../src/lib/db/schema";
import { eq } from "drizzle-orm";
import { CFTC_SOURCE, EIA_SOURCE, MARS_SOURCE, NASS_SOURCE, SERIES_LABELS } from "../src/lib/seriesConfig";
import { registerSource } from "../src/lib/store";

if (existsSync(".env")) process.loadEnvFile(".env");

await registerSource(EIA_SOURCE);
await registerSource(NASS_SOURCE);
await registerSource(CFTC_SOURCE);
await registerSource(MARS_SOURCE);
const db = getDb();
const sourceIds = new Map<string, number>();
for (const code of [EIA_SOURCE.code, NASS_SOURCE.code, CFTC_SOURCE.code, MARS_SOURCE.code]) {
  const [row] = await db.select().from(sources).where(eq(sources.code, code)).limit(1);
  if (!row) throw new Error(`${code} source was not saved`);
  sourceIds.set(code, row.id);
}

for (const [code, label] of Object.entries(SERIES_LABELS)) {
  await db
    .insert(series)
    .values({ code, name: label.name, unit: label.unit, marketTimezone: label.marketTimezone, sourceId: sourceIds.get(label.sourceCode)! })
    .onDuplicateKeyUpdate({ set: { name: label.name, unit: label.unit, marketTimezone: label.marketTimezone } });
}
await closeDb();
console.log("Library seeded: 4 sources and", Object.keys(SERIES_LABELS).length, "series.");
