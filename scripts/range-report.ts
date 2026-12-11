import { existsSync, writeFileSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { sendTelegram } from "../src/lib/notify";
import { asOf } from "../src/lib/store";
import { MARKETS } from "../src/scanner/markets";
import { rangeTest } from "../src/scanner/range";
import { buildRangeReport } from "../src/scanner/rangeReport";

/**
 * Gate C, range forecast test (claude/predictor-gate-c.md). Reads the daily spot prices of WTI, Henry Hub and corn,
 * runs the fixed test, writes .patch-backups/range-report-DATE.md and .csv, and sends a short Telegram summary when
 * TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set. Read-only: it never writes to the database.
 * The rules take no options on purpose: they were fixed before the run.
 */
if (existsSync(".env")) process.loadEnvFile(".env");

const results = [];
for (const m of MARKETS) {
  const rows = await asOf(m.price, new Date().toISOString());
  const prices = rows.map((r) => ({ date: r.obsDate, value: r.value }));
  console.log(`${m.price}: ${prices.length} rows${prices[0] ? `, ${prices[0].date} to ${prices[prices.length - 1]!.date}` : ""}`);
  const started = Date.now();
  const r = rangeTest(m.code, prices);
  console.log(`${m.code}: ${r.verdict} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  results.push(r);
}
await closeDb();

const today = new Date().toISOString().slice(0, 10);
const report = buildRangeReport(results, today);
writeFileSync(`.patch-backups/range-report-${today}.md`, report.markdown);
writeFileSync(`.patch-backups/range-report-${today}.csv`, report.csv);
console.log(`\n${report.markdown}`);

const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_CHAT_ID;
if (token && chatId) {
  await sendTelegram({ token, chatId, text: report.telegram });
  console.log("Telegram summary sent.");
} else {
  console.log("Telegram summary skipped (no token or chat id).");
}
