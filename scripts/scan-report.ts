import { existsSync, writeFileSync } from "node:fs";
import { closeDb, getDb } from "../src/lib/db/client";
import { settings } from "../src/lib/db/schema";
import { sendTelegram } from "../src/lib/notify";
import { asOf } from "../src/lib/store";
import { DEFAULT_CONFIG } from "../src/scanner/config";
import { rollAdjusted } from "../src/scanner/futures";
import { FUTURES_MARKETS, MARKETS } from "../src/scanner/markets";
import { buildReport } from "../src/scanner/report";
import { seasonalBenchmark } from "../src/scanner/seasonal";
import type { Point } from "../src/scanner/types";
import { walkForward, type WalkForwardResult } from "../src/scanner/walkforward";

/**
 * First honest result (Gate A). Reads every needed series from the database, tests each market against each
 * history window on unseen days, writes .patch-backups/scanner-report-DATE.md and .csv, and sends a short
 * Telegram summary when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set.
 * Usage: npm run scan-report [-- --test-years 20 --selection split --windows 10,15 --markets WTI,HENRY_HUB]
 * Alert range: --min 85 --max 95 (percent, default 90 and 100).
 * Futures test (needs npm run backfill-futures first): add --futures, and optionally --features extended --targets vol.
 * --futures swaps the spot price for the roll-adjusted front-month futures index (WTI_FUT, HENRY_HUB_FUT; no corn).
 * Options change the test, so the report files get a suffix such as -ty20-split.
 */
if (existsSync(".env")) process.loadEnvFile(".env");

// Values saved on the admin Settings page are the defaults; command-line options override them.
const saved = new Map<string, string>();
try {
  for (const r of await getDb().select().from(settings)) saved.set(r.settingKey, r.value);
} catch {
  console.log("Saved settings not reachable: using built-in defaults.");
}
const savedNumber = (key: string, fallback: number): number => {
  const n = Number(saved.get(key));
  return saved.has(key) && Number.isFinite(n) ? n : fallback;
};

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const testYears = Number(arg("test-years") ?? savedNumber("scanner.testYears", DEFAULT_CONFIG.testYears));
if (!Number.isInteger(testYears) || testYears < 1 || testYears > 40) throw new Error("--test-years must be a whole number from 1 to 40");
const selectionArg = arg("selection") ?? "same";
if (selectionArg !== "same" && selectionArg !== "split") throw new Error("--selection must be same or split");
const selection: "same" | "split" = selectionArg;
const minPct = Number(arg("min") ?? savedNumber("alerts.threshold", DEFAULT_CONFIG.threshold * 100));
const maxPct = Number(arg("max") ?? savedNumber("alerts.maxAccuracy", DEFAULT_CONFIG.thresholdMax * 100));
if (!(minPct >= 50 && minPct <= 99) || !(maxPct > minPct && maxPct <= 100)) throw new Error("--min must be 50 to 99 and --max must be above it, up to 100");
const futures = process.argv.includes("--futures");
const featuresArg = arg("features") ?? "base";
if (featuresArg !== "base" && featuresArg !== "extended") throw new Error("--features must be base or extended");
const targetsArg = arg("targets") ?? "pct";
if (targetsArg !== "pct" && targetsArg !== "vol") throw new Error("--targets must be pct or vol");
const featureSet: "base" | "extended" = featuresArg;
const targetMode: "pct" | "vol" = targetsArg;
if (featuresArg === "extended" && !futures) throw new Error("--features extended needs --futures");
const cfg = {
  ...DEFAULT_CONFIG,
  minCases: savedNumber("alerts.minCases", DEFAULT_CONFIG.minCases),
  testYears,
  selection,
  threshold: minPct / 100,
  thresholdMax: maxPct / 100,
  featureSet,
  targetMode,
  priceNote: futures
    ? "Prices are a roll-adjusted index of EIA front-month NYMEX futures (research data, history ends 2024-04-05), so results are not trading results."
    : DEFAULT_CONFIG.priceNote,
};
const WINDOWS: (number | "all")[] = (arg("windows") ?? saved.get("scanner.windowYears") ?? "5,10,15,20,30,all")
  .split(",")
  .map((w) => (w === "all" ? "all" : Number(w)));
if (WINDOWS.some((w) => w !== "all" && (!Number.isInteger(w) || w < 1))) throw new Error("--windows must be whole numbers or all, separated by commas");
const wantedMarkets = arg("markets")?.split(",");
const markets = (futures ? FUTURES_MARKETS : MARKETS).filter((m) => !wantedMarkets || wantedMarkets.includes(m.code));
const savedKeys = ["scanner.testYears", "scanner.windowYears", "alerts.threshold", "alerts.maxAccuracy", "alerts.minCases"];
const custom = process.argv.slice(2).some((a) => a.startsWith("--")) || savedKeys.some((k) => saved.has(k));
console.log(`Options: test years ${testYears}, alert range ${minPct}-${maxPct}%, minimum cases ${cfg.minCases}, windows ${WINDOWS.join(",")}`);
const suffix = custom ? `-ty${testYears}-${selectionArg}${minPct !== 90 || maxPct !== 100 ? `-r${minPct}-${maxPct}` : ""}${futures ? `-fut-${featuresArg}-${targetsArg}` : targetsArg === "vol" ? "-vol" : ""}` : "";
const today = new Date().toISOString().slice(0, 10);

const adjusted = new Set(markets.filter((m) => m.future1).map((m) => m.price));
const codes = [
  ...new Set(
    markets.flatMap((m) => [m.price, m.fundamental, m.positioning, m.spot, m.future1, m.future2, m.openInterest].filter((c): c is string => !!c && !adjusted.has(c))),
  ),
];
const data: Record<string, Point[]> = {};
for (const code of codes) {
  const rows = await asOf(code, new Date().toISOString());
  data[code] = rows.map((r) => ({ date: r.obsDate, value: r.value }));
  console.log(`${code}: ${rows.length} rows${rows[0] ? `, ${rows[0].obsDate} to ${rows[rows.length - 1]!.obsDate}` : ""}`);
}
await closeDb();

for (const m of markets) {
  if (!m.future1 || !m.future2) continue;
  const { series, rolls } = rollAdjusted(data[m.future1] ?? [], data[m.future2] ?? []);
  data[m.price] = series;
  console.log(`${m.price}: ${series.length} rows, ${rolls.length} roll days detected`);
}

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
