import { existsSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { runMagnumUpdate } from "../src/lib/lottery/magnumUpdate";

/**
 * Pulls the last 30 days of Magnum 4D results and stores any new draws.
 * Usage: npm run update-magnum      (the daily job does the same; this is for a manual run or a catch-up)
 * Safe to run again: stored draws are skipped.
 */
if (existsSync(".env")) process.loadEnvFile(".env");
const note = await runMagnumUpdate();
console.log(note);
await closeDb();
process.exit(note.includes("failed") || note.includes("CHECK") ? 1 : 0);
