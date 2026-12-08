import { stdev } from "@/scanner/stats";
import type { Point, ScannerConfig } from "@/scanner/types";

/** The target grid in use: percent of price, or multiples of the trailing volatility. */
export function targetGrid(cfg: ScannerConfig): number[] {
  return cfg.targetMode === "vol" ? cfg.volTargets : cfg.targets;
}

/**
 * Trailing volatility at each row: the standard deviation of the last `window` daily percent changes
 * ending at that row, in percent. Null until the window is full or when a price is not positive.
 * Uses only rows up to and including the row, so it is known on the decision day.
 */
export function volSeries(prices: Point[], window: number): (number | null)[] {
  const out: (number | null)[] = new Array(prices.length).fill(null);
  if (window < 2) return out;
  const rets: (number | null)[] = prices.map((p, i) => {
    const prev = prices[i - 1];
    if (!prev || prev.value <= 0 || p.value <= 0) return null;
    return ((p.value - prev.value) / prev.value) * 100;
  });
  for (let i = window; i < prices.length; i++) {
    const slice = rets.slice(i - window + 1, i + 1);
    if (slice.some((r) => r === null)) continue;
    out[i] = stdev(slice as number[]);
  }
  return out;
}

/**
 * Target in percent of entry price for a decision row. In "pct" mode it is the grid value.
 * In "vol" mode it is the grid value times the trailing daily volatility times sqrt(hold), so a bigger hold
 * asks for a bigger move. The configured cost is added. Null when volatility is unknown or zero.
 */
export function effectiveTargetPct(
  cfg: ScannerConfig,
  vol: (number | null)[],
  index: number,
  grid: number,
  hold: number,
): number | null {
  if (cfg.targetMode !== "vol") return grid + cfg.costPct;
  const v = vol[index];
  if (v === null || v === undefined || v <= 0) return null;
  return grid * v * Math.sqrt(hold) + cfg.costPct;
}
