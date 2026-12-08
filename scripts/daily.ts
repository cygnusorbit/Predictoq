import { existsSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { createEiaCollector } from "../src/lib/collectors/eia";
import { recordFlags } from "../src/lib/checks";
import { formatHealthNote } from "../src/lib/health";
import { sendTelegram } from "../src/lib/notify";
import { runCollectors } from "../src/lib/runner";
import { EIA_SERIES } from "../src/lib/seriesConfig";
import type { Collector } from "../src/lib/collectors/types";

if (existsSync(".env")) process.loadEnvFile(".env");

const now = new Date();
const collectors: Collector[] = [];
if (process.env.EIA_API_KEY) {
  collectors.push(createEiaCollector({ apiKey: process.env.EIA_API_KEY, seriesMap: EIA_SERIES }));
} else {
  console.error("EIA_API_KEY is not set: EIA collector skipped.");
}

const results = await runCollectors(collectors, now);

let newFlags = 0;
for (const code of Object.keys(EIA_SERIES)) newFlags += await recordFlags(code);

const note = formatHealthNote(results, newFlags, process.env.NOTE_LOCALE ?? "en");
console.log(note);

const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_CHAT_ID;
if (token && chatId) await sendTelegram({ token, chatId, text: note });
else console.error("Telegram not configured: note printed only.");

await closeDb();
process.exit(results.some((r) => r.status === "failed") ? 1 : 0);
