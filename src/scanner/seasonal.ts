import { outcome } from "@/scanner/outcome";
import { effectiveTargetPct, volSeries } from "@/scanner/targets";
import type { Direction, Point, ScannerConfig } from "@/scanner/types";

function sameDateYearsAgo(date: string, years: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

function lastIndexOnOrBefore(prices: Point[], date: string): number {
  let lo = 0;
  let hi = prices.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (prices[mid]!.date <= date) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/**
 * The MRCI-style benchmark: for each test day, the same calendar day in each earlier year (inside the history
 * window) is one case. Years without a price within 4 days, or without a known outcome, are ignored.
 */
export function seasonalBenchmark(
  prices: Point[],
  testDays: string[],
  cfg: ScannerConfig,
  dir: Direction,
  targetPct: number,
  holdDays: number,
): { cases: number; hits: number; accuracy: number } {
  const years = cfg.windowYears === "all" ? 40 : cfg.windowYears;
  const vol = cfg.targetMode === "vol" ? volSeries(prices, cfg.volWindow) : [];
  let cases = 0;
  let hits = 0;
  for (const day of testDays) {
    for (let y = 1; y <= years; y++) {
      const target = sameDateYearsAgo(day, y);
      const idx = lastIndexOnOrBefore(prices, target);
      if (idx < 0) continue;
      const gap = (Date.parse(`${target}T00:00:00Z`) - Date.parse(`${prices[idx]!.date}T00:00:00Z`)) / 86_400_000;
      if (gap > 4) continue;
      const goal = effectiveTargetPct(cfg, vol, idx, targetPct, holdDays);
      if (goal === null) continue;
      const r = outcome(prices, idx, dir, goal, holdDays);
      if (r === null) continue;
      cases++;
      if (r) hits++;
    }
  }
  return { cases, hits, accuracy: cases === 0 ? 0 : hits / cases };
}
