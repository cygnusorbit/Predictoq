import { buildFeatures, type FeatureVector, type Market } from "@/scanner/markets";
import { findSimilar } from "@/scanner/match";
import { makeClaim, type Claim } from "@/scanner/claim";
import { buildOutcomeTable } from "@/scanner/table";
import type { Point, ScannerConfig } from "@/scanner/types";

export type ClaimRecord = {
  market: string;
  date: string;
  claim: Claim;
  actualHit: boolean;
  /** The claim met the alert bar (threshold on raw accuracy or lower bound, per config). */
  signal: boolean;
  /** Below the bar but inside the near-miss band. Logged, never alerted. */
  nearMiss: boolean;
};

export type WalkForwardResult = {
  market: string;
  windowYears: number | "all";
  tested: number;
  skipped: number;
  shortHistory: boolean;
  records: ClaimRecord[];
};

function yearsBefore(date: string, years: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

/**
 * Scores the scanner on unseen days. For each test day it matches only past days whose outcomes were already
 * known that day, makes the claim, then records what really happened.
 */
export function walkForward(
  market: Market,
  data: Record<string, Point[]>,
  cfg: ScannerConfig,
  windowYears: number | "all",
): WalkForwardResult {
  const prices = data[market.price] ?? [];
  const empty: WalkForwardResult = { market: market.code, windowYears, tested: 0, skipped: 0, shortHistory: false, records: [] };
  if (prices.length === 0) return { ...empty, shortHistory: true };
  const first = prices[0]!.date;
  const last = prices[prices.length - 1]!.date;
  const spanYears = (Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / (365.25 * 86_400_000);
  if (spanYears < cfg.minHistoryYears) return { ...empty, shortHistory: true };

  const table = buildOutcomeTable(prices, cfg);
  const vectors: (FeatureVector | null)[] = prices.map((_, i) => buildFeatures(market, data, i, cfg));
  const testFloor = yearsBefore(last, cfg.testYears);
  const start = prices.findIndex((p) => p.date >= testFloor);

  let tested = 0;
  let skipped = 0;
  const records: ClaimRecord[] = [];
  for (let t = start; t >= 0 && t < prices.length; t++) {
    const v = vectors[t];
    if (!v) {
      skipped++;
      continue;
    }
    tested++;
    const windowFloor = windowYears === "all" ? "" : yearsBefore(v.date, windowYears);
    const similarByHold: Record<number, FeatureVector[]> = {};
    for (const hold of cfg.holds) {
      const past: FeatureVector[] = [];
      for (let k = t - 1 - hold; k >= 0; k--) {
        const pv = vectors[k];
        if (!pv) continue;
        if (pv.date < windowFloor) break;
        past.push(pv);
      }
      past.reverse();
      similarByHold[hold] = findSimilar(past, v, cfg, hold);
    }
    const claim = makeClaim(table, similarByHold, t, cfg);
    if (!claim || claim.accuracy < cfg.nearMissLow) {
      skipped++;
      continue;
    }
    const hit = table.outcomeAt(claim.dir, claim.targetPct, claim.holdDays, t);
    if (hit === null) {
      skipped++;
      continue;
    }
    const measure = cfg.thresholdOn === "raw" ? claim.accuracy : claim.lowerBound;
    const signal = measure >= cfg.threshold && measure <= cfg.thresholdMax;
    const nearMiss = !signal && claim.accuracy >= cfg.nearMissLow && claim.accuracy <= cfg.nearMissHigh;
    records.push({ market: market.code, date: v.date, claim, actualHit: hit, signal, nearMiss });
  }
  return { market: market.code, windowYears, tested, skipped, shortHistory: false, records };
}
