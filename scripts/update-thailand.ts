import { existsSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { runThailandUpdate } from "../src/lib/lottery/thailandUpdate";

/**
 * Pulls any new Thai Government Lottery draws and stores them.
 * Usage: npm run update-thailand      (the daily job does the same; this is for a manual run or a catch-up)
 * Safe to run again: stored draws are skipped.
 */
if (existsSync(".env")) process.loadEnvFile(".env");
const note = await runThailandUpdate();
console.log(note);
await closeDb();
process.exit(note.includes("failed") || note.includes("CHECK") ? 1 : 0);
