import { existsSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { dailyOptionsFromEnv, runDaily } from "../src/lib/daily";

if (existsSync(".env")) process.loadEnvFile(".env");

const opts = dailyOptionsFromEnv();
if (opts.collectors.length === 0) console.error("EIA_API_KEY is not set: EIA collector skipped.");
if (!opts.telegram) console.error("Telegram not configured: note printed only.");

const out = await runDaily(opts);
console.log(out.note);
await closeDb();
process.exit(out.ok ? 0 : 1);
