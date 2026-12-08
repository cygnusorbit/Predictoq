import { migrate } from "drizzle-orm/mysql2/migrator";
import { getDb } from "@/lib/db/client";

export async function migrateDb(): Promise<void> {
  await migrate(getDb(), { migrationsFolder: "./drizzle" });
}
