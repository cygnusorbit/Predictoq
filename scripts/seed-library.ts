import { existsSync } from "node:fs";
import { closeDb, getDb } from "../src/lib/db/client";
import { series, sources } from "../src/lib/db/schema";
import { eq } from "drizzle-orm";
import { EIA_SOURCE, SERIES_LABELS } from "../src/lib/seriesConfig";
import { registerSource } from "../src/lib/store";

if (existsSync(".env")) process.loadEnvFile(".env");

await registerSource(EIA_SOURCE);
const db = getDb();
const [eia] = await db.select().from(sources).where(eq(sources.code, EIA_SOURCE.code)).limit(1);
if (!eia) throw new Error("EIA source was not saved");

for (const [code, label] of Object.entries(SERIES_LABELS)) {
  await db
    .insert(series)
    .values({ code, name: label.name, unit: label.unit, marketTimezone: label.marketTimezone, sourceId: eia.id })
    .onDuplicateKeyUpdate({ set: { name: label.name, unit: label.unit, marketTimezone: label.marketTimezone } });
}
await closeDb();
console.log("Library seeded: EIA and", Object.keys(SERIES_LABELS).length, "series.");
