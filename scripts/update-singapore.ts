import { existsSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { runSingaporeUpdate } from "../src/lib/lottery/singaporeUpdate";

/**
 * Pulls any new Singapore TOTO and 4D draws and stores them.
 * Usage: npm run update-singapore      (the daily job does the same; this is for a manual run or a catch-up)
 * Safe to run again: stored draws are skipped.
 */
if (existsSync(".env")) process.loadEnvFile(".env");
const note = await runSingaporeUpdate();
console.log(note);
await closeDb();
process.exit(note.includes("failed") || note.includes("CHECK") ? 1 : 0);
