import { mean, stdev } from "@/scanner/stats";
import type { FeatureVector } from "@/scanner/markets";
import type { ScannerConfig } from "@/scanner/types";

function dayDiff(a: string, b: string): number {
  return Math.abs((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

/**
 * Past days most like the query, standardized with past statistics only.
 * Keeps the closest share, then keeps one day per episode: days too close to an already kept day are dropped.
 */
export function findSimilar(
  past: FeatureVector[],
  query: FeatureVector,
  cfg: ScannerConfig,
  holdDays: number,
): FeatureVector[] {
  if (past.length === 0) return [];
  const dims = query.values.length;
  const mu: number[] = [];
  const sd: number[] = [];
  for (let k = 0; k < dims; k++) {
    const col = past.map((p) => p.values[k]!);
    mu.push(mean(col));
    const s = stdev(col);
    sd.push(s === 0 ? 1 : s);
  }
  const scored = past.map((p) => {
    let sum = 0;
    for (let k = 0; k < dims; k++) {
      const diff = (p.values[k]! - query.values[k]!) / sd[k]!;
      sum += diff * diff;
    }
    return { p, d: Math.sqrt(sum) };
  });
  scored.sort((a, b) => a.d - b.d || a.p.date.localeCompare(b.p.date));
  const n = Math.max(1, Math.ceil(past.length * cfg.similarShare - 1e-9));
  const minGap = holdDays === 0 ? 0 : Math.ceil((holdDays + 1) * 1.4);
  const kept: FeatureVector[] = [];
  for (const { p } of scored.slice(0, n)) {
    if (kept.every((k) => dayDiff(k.date, p.date) >= minGap)) kept.push(p);
  }
  return kept;
}
