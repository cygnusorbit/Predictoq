import { mean, stdev } from "@/scanner/stats";
import type { FeatureVector } from "@/scanner/markets";
import type { ScannerConfig } from "@/scanner/types";

function dayDiff(a: string, b: string): number {
  return Math.abs((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

/** Indices of the n smallest distances (ties broken by lower index = earlier date), in ranked order. */
function smallestN(d: Float64Array, n: number): number[] {
  const idx = Array.from({ length: d.length }, (_, i) => i);
  const less = (a: number, b: number) => d[a]! < d[b]! || (d[a]! === d[b]! && a < b);
  const k = Math.min(n, idx.length) - 1;
  let lo = 0;
  let hi = idx.length - 1;
  while (lo < hi) {
    const pivot = idx[(lo + hi) >> 1]!;
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (less(idx[i]!, pivot)) i++;
      while (less(pivot, idx[j]!)) j--;
      if (i <= j) {
        const t = idx[i]!;
        idx[i] = idx[j]!;
        idx[j] = t;
        i++;
        j--;
      }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else break;
  }
  return idx.slice(0, k + 1).sort((a, b) => (less(a, b) ? -1 : 1));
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
  const dist = new Float64Array(past.length);
  past.forEach((p, i) => {
    let sum = 0;
    for (let k = 0; k < dims; k++) {
      const diff = (p.values[k]! - query.values[k]!) / sd[k]!;
      sum += diff * diff;
    }
    dist[i] = Math.sqrt(sum);
  });
  const n = Math.max(1, Math.ceil(past.length * cfg.similarShare - 1e-9));
  const minGap = holdDays === 0 ? 0 : Math.ceil((holdDays + 1) * 1.4);
  const kept: FeatureVector[] = [];
  for (const i of smallestN(dist, n)) {
    const p = past[i]!;
    if (kept.every((k) => dayDiff(k.date, p.date) >= minGap)) kept.push(p);
  }
  return kept;
}
