import { existsSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { migrateDb } from "../src/lib/db/migrate";

if (existsSync(".env")) process.loadEnvFile(".env");
await migrateDb();
await closeDb();
console.log("Migrations applied.");
