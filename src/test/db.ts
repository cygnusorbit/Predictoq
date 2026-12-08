import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { migrateDb } from "@/lib/db/migrate";

const TABLES = [
  "observation_revisions",
  "observations",
  "data_flags",
  "collector_runs",
  "series",
  "sources",
];

export async function prepareTestDb(): Promise<void> {
  await migrateDb();
  await resetTestDb();
}

export async function resetTestDb(): Promise<void> {
  const db = getDb();
  for (const t of TABLES) await db.execute(sql.raw(`DELETE FROM ${t}`));
}
