import type { ScannerConfig } from "@/scanner/types";
import type { ClaimRecord, WalkForwardResult } from "@/scanner/walkforward";

export type Verdict = "pass" | "weak" | "fail";

export type Report = { markdown: string; csv: string; telegram: string; verdict: Verdict };

type Group = {
  market: string;
  window: string;
  shortHistory: boolean;
  tested: number;
  claims: number;
  signals: number;
  nearMisses: number;
  actualSignals: number;
  actualClaims: number;
  claimedRaw: number;
  claimedLower: number;
  baseRate: number;
  seasonal: number | null;
};

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const windowLabel = (w: number | "all") => (w === "all" ? "all years" : `${w} years`);
const avg = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const hitRate = (rs: ClaimRecord[]) => (rs.length === 0 ? 0 : rs.filter((r) => r.actualHit).length / rs.length);

function summarize(r: WalkForwardResult, benchmarks: Record<string, { accuracy: number; cases: number }>): Group {
  const signals = r.records.filter((x) => x.signal);
  const bench = benchmarks[`${r.market}|${r.windowYears}`];
  return {
    market: r.market,
    window: windowLabel(r.windowYears),
    shortHistory: r.shortHistory,
    tested: r.tested,
    claims: r.records.length,
    signals: signals.length,
    nearMisses: r.records.filter((x) => x.nearMiss).length,
    actualSignals: hitRate(signals),
    actualClaims: hitRate(r.records),
    claimedRaw: avg(signals.map((x) => x.claim.accuracy)),
    claimedLower: avg(signals.map((x) => x.claim.lowerBound)),
    baseRate: avg((signals.length > 0 ? signals : r.records).map((x) => x.claim.baseRate)),
    seasonal: bench && bench.cases > 0 ? bench.accuracy : null,
  };
}

function verdictFor(groups: Group[], cfg: ScannerConfig): Verdict {
  const usable = groups.filter((g) => !g.shortHistory);
  const passes = usable.some(
    (g) =>
      g.signals >= cfg.minCases &&
      g.actualSignals >= g.claimedRaw - 0.05 &&
      g.actualSignals - g.baseRate >= cfg.baseRateMargin &&
      g.actualSignals > (g.seasonal ?? 0),
  );
  if (passes) return "pass";
  const weak = usable.some((g) => g.claims >= cfg.minCases && g.actualClaims >= 0.7 && g.actualClaims - g.baseRate >= cfg.baseRateMargin);
  return weak ? "weak" : "fail";
}

const VERDICT_TEXT: Record<Verdict, string> = {
  pass: "At least one setup won about as often as it claimed on unseen days, beat the base rate and beat the seasonal benchmark. Continue to Plan 3.",
  weak: "Some setups reach 70 to 85 percent on unseen days but do not clear every test. Options: lower the bar and say so, add data, or narrow to the markets that work.",
  fail: "Nothing beat chance on unseen days. Pivot before building alerts (data farm, lottery, driver dashboard).",
};

export function buildReport(
  results: WalkForwardResult[],
  benchmarks: Record<string, { accuracy: number; cases: number }>,
  cfg: ScannerConfig,
  today: string,
): Report {
  const groups = results.map((r) => summarize(r, benchmarks));
  const verdict = verdictFor(groups, cfg);

  const rows = groups.map((g) =>
    g.shortHistory
      ? `| ${g.market} | ${g.window} | short history, not scored | | | | | | |`
      : `| ${g.market} | ${g.window} | ${g.tested} | ${g.signals} | ${pct(g.claimedRaw)} / ${pct(g.claimedLower)} | ${pct(g.actualSignals)} | ${pct(g.baseRate)} | ${g.seasonal === null ? "n/a" : pct(g.seasonal)} | ${g.nearMisses} |`,
  );
  const markdown = [
    `# Predictoq scanner report, ${today}`,
    "",
    `Verdict: **${verdict.toUpperCase()}**. ${VERDICT_TEXT[verdict]}`,
    "",
    "| Market | Window | Days tested | Signals | Claimed (raw / lower bound) | Actual | Base rate | Seasonal | Near misses |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
    `Alert range ${pct(cfg.threshold)}${cfg.thresholdMax < 1 ? ` to ${pct(cfg.thresholdMax)}` : " and up"} on ${cfg.thresholdOn === "raw" ? "raw accuracy" : "lower bound"}; at least ${cfg.minCases} cases; the claim must beat the base rate by ${pct(cfg.baseRateMargin)}.`,
    "Test: the last " + cfg.testYears + " years, using only days whose outcomes were already known. " + cfg.priceNote,
    `Inputs: ${cfg.featureSet === "extended" ? "momentum, storage, positioning level plus basis, calendar spread, positioning change and storage surprise" : "momentum, storage and positioning level"}. Targets: ${cfg.targetMode === "vol" ? "multiples of recent volatility times the square root of the hold" : "fixed percent moves"}.`,
    ...(cfg.selection === "split"
      ? ["Target and hold were picked on the older half of the similar days; the accuracy shown is from the newer half."]
      : []),
    "Forecast, not financial advice.",
    "",
  ].join("\n");

  const csvRows = results.flatMap((r) =>
    r.records.map((x) =>
      [r.market, windowLabel(r.windowYears), x.date, x.claim.dir, x.claim.targetPct, x.claim.holdDays, x.claim.hits, x.claim.cases,
        x.claim.accuracy.toFixed(4), x.claim.lowerBound.toFixed(4), x.claim.baseRate.toFixed(4), x.actualHit, x.signal, x.nearMiss].join(","),
    ),
  );
  const csv = ["market,window,date,dir,target,hold,hits,cases,accuracy,lowerBound,baseRate,actualHit,signal,nearMiss", ...csvRows].join("\n");

  const scored = groups.filter((g) => !g.shortHistory && g.signals > 0);
  scored.sort((a, b) => b.actualSignals - a.actualSignals);
  const best = scored[0];
  const lines = [
    `Predictoq scanner report ${today}`,
    `Verdict: ${verdict.toUpperCase()}`,
    best
      ? `Best: ${best.market}, ${best.window}: ${best.signals} signals, ${pct(best.actualSignals)} actual vs ${pct(best.claimedRaw)} claimed (base ${pct(best.baseRate)}).`
      : "No signals met the bar.",
    `${cfg.priceNote} Forecast, not financial advice.`,
  ];
  const telegram = lines.join("\n").slice(0, 590);
  return { markdown, csv, telegram, verdict };
}
