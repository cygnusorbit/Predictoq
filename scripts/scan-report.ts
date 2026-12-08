import { existsSync, writeFileSync } from "node:fs";
import { closeDb } from "../src/lib/db/client";
import { sendTelegram } from "../src/lib/notify";
import { asOf } from "../src/lib/store";
import { DEFAULT_CONFIG } from "../src/scanner/config";
import { MARKETS } from "../src/scanner/markets";
import { buildReport } from "../src/scanner/report";
import { seasonalBenchmark } from "../src/scanner/seasonal";
import type { Point } from "../src/scanner/types";
import { walkForward, type WalkForwardResult } from "../src/scanner/walkforward";

/**
 * First honest result (Gate A). Reads every needed series from the database, tests each market against each
 * history window on unseen days, writes .patch-backups/scanner-report-DATE.md and .csv, and sends a short
 * Telegram summary when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set.
 * Usage: npm run scan-report [-- --test-years 20 --selection split --windows 10,15 --markets WTI,HENRY_HUB]
 * Options change the test, so the report files get a suffix such as -ty20-split.
 */
if (existsSync(".env")) process.loadEnvFile(".env");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const testYears = Number(arg("test-years") ?? DEFAULT_CONFIG.testYears);
if (!Number.isInteger(testYears) || testYears < 1 || testYears > 40) throw new Error("--test-years must be a whole number from 1 to 40");
const selectionArg = arg("selection") ?? "same";
if (selectionArg !== "same" && selectionArg !== "split") throw new Error("--selection must be same or split");
const selection: "same" | "split" = selectionArg;
const cfg = { ...DEFAULT_CONFIG, testYears, selection };
const WINDOWS: (number | "all")[] = (arg("windows") ?? "5,10,15,20,30,all")
  .split(",")
  .map((w) => (w === "all" ? "all" : Number(w)));
if (WINDOWS.some((w) => w !== "all" && (!Number.isInteger(w) || w < 1))) throw new Error("--windows must be whole numbers or all, separated by commas");
const wantedMarkets = arg("markets")?.split(",");
const markets = MARKETS.filter((m) => !wantedMarkets || wantedMarkets.includes(m.code));
const custom = process.argv.slice(2).some((a) => a.startsWith("--"));
const suffix = custom ? `-ty${testYears}-${selectionArg}` : "";
const today = new Date().toISOString().slice(0, 10);

const codes = [...new Set(markets.flatMap((m) => [m.price, m.fundamental, m.positioning]))];
const data: Record<string, Point[]> = {};
for (const code of codes) {
  const rows = await asOf(code, new Date().toISOString());
  data[code] = rows.map((r) => ({ date: r.obsDate, value: r.value }));
  console.log(`${code}: ${rows.length} rows${rows[0] ? `, ${rows[0].obsDate} to ${rows[rows.length - 1]!.obsDate}` : ""}`);
}
await closeDb();

const results: WalkForwardResult[] = [];
const benchmarks: Record<string, { accuracy: number; cases: number }> = {};
for (const market of markets) {
  for (const windowYears of WINDOWS) {
    const res = walkForward(market, data, cfg, windowYears);
    results.push(res);
    const winCfg = { ...cfg, windowYears };
    let cases = 0;
    let hits = 0;
    for (const rec of res.records.filter((r) => r.signal)) {
      const b = seasonalBenchmark(data[market.price]!, [rec.date], winCfg, rec.claim.dir, rec.claim.targetPct, rec.claim.holdDays);
      cases += b.cases;
      hits += b.hits;
    }
    benchmarks[`${market.code}|${windowYears}`] = { cases, accuracy: cases === 0 ? 0 : hits / cases };
    console.log(`${market.code} ${windowYears}: ${res.shortHistory ? "short history" : `${res.records.length} claims, ${res.records.filter((r) => r.signal).length} signals`}`);
  }
}

const report = buildReport(results, benchmarks, cfg, today);
writeFileSync(`.patch-backups/scanner-report-${today}${suffix}.md`, report.markdown);
writeFileSync(`.patch-backups/scanner-report-${today}${suffix}.csv`, report.csv);
console.log(`\n${report.markdown}`);

const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_CHAT_ID;
if (token && chatId) {
  await sendTelegram({ token, chatId, text: report.telegram });
  console.log("Telegram summary sent.");
} else {
  console.log("Telegram summary skipped (no token or chat id).");
}
