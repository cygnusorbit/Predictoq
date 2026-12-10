import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { getDb, closeDb } from "@/lib/db/client";
import { migrateDb } from "@/lib/db/migrate";
import { assertTestDatabase } from "@/test/guard";

const TABLES = [
  "sources",
  "series",
  "observations",
  "observation_revisions",
  "collector_runs",
  "data_flags",
];

beforeAll(async () => {
  assertTestDatabase();
  await migrateDb();
  const db = getDb();
  await db.execute(sql`SET FOREIGN_KEY_CHECKS = 0`);
  for (const t of TABLES) await db.execute(sql.raw(`TRUNCATE TABLE ${t}`));
  await db.execute(sql`SET FOREIGN_KEY_CHECKS = 1`);
});

afterAll(async () => {
  await closeDb();
});

describe("schema", () => {
  it("creates all six tables after migrate", async () => {
    const db = getDb();
    const [rows] = await db.execute(
      sql`SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()`,
    );
    const names = (rows as unknown as { name: string }[]).map((r) => r.name);
    for (const t of TABLES) expect(names).toContain(t);
  });

  it("rejects a duplicate observation for the same series, date and source", async () => {
    const db = getDb();
    await db.execute(
      sql`INSERT INTO sources (code, name, page_url) VALUES ('s1', 'Source 1', 'https://example.org/page')`,
    );
    await db.execute(
      sql`INSERT INTO series (code, name, unit, market_timezone, source_id)
          SELECT 'X', 'Series X', 'USD', 'UTC', id FROM sources WHERE code = 's1'`,
    );
    const insert = () =>
      db.execute(
        sql`INSERT INTO observations (series_id, obs_date, value, source_id, collected_at)
            SELECT se.id, '2026-12-01', 1.5, so.id, '2026-12-02 00:00:00'
            FROM series se, sources so WHERE se.code = 'X' AND so.code = 's1'`,
      );
    await insert();
    await expect(insert()).rejects.toThrow();
  });

  it("rejects a source with no pageUrl", async () => {
    const db = getDb();
    await expect(
      db.execute(sql`INSERT INTO sources (code, name) VALUES ('s2', 'No link')`),
    ).rejects.toThrow();
  });
});
