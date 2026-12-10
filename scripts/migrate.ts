import { existsSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { migrateDb } from "../src/lib/db/migrate";

// Same order as Next.js: .env.local wins over .env, so the migration runs on the DB the app uses.
for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
await migrateDb();
await closeDb();
console.log("Migrations applied.");
