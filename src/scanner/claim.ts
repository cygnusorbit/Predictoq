import { wilsonLower } from "@/scanner/stats";
import type { FeatureVector } from "@/scanner/markets";
import type { OutcomeTable } from "@/scanner/table";
import type { Direction, ScannerConfig } from "@/scanner/types";

export type Claim = {
  dir: Direction;
  targetPct: number;
  holdDays: number;
  hits: number;
  cases: number;
  accuracy: number;
  lowerBound: number;
  baseRate: number;
};

/**
 * Best claim for a decision day, or null. For each direction, target and hold, accuracy is the share of
 * similar past days (with outcomes already known on the decision day) that reached the target within the hold.
 * A claim needs enough cases and must beat the base rate by the configured margin.
 */
export function makeClaim(
  table: OutcomeTable,
  similarByHold: Record<number, FeatureVector[]>,
  decisionIndex: number,
  cfg: ScannerConfig,
): Claim | null {
  let best: Claim | null = null;
  for (const hold of cfg.holds) {
    const similar = similarByHold[hold] ?? [];
    const indices = similar.map((v) => table.indexOf(v.date)).filter((i) => i >= 0 && i + 1 + hold <= decisionIndex);
    if (indices.length < cfg.minCases) continue;
    for (const dir of ["long", "short"] as Direction[]) {
      for (const target of cfg.targets) {
        let cases = 0;
        let hits = 0;
        for (const i of indices) {
          const r = table.outcomeAt(dir, target, hold, i);
          if (r === null) continue;
          cases++;
          if (r) hits++;
        }
        if (cases < cfg.minCases) continue;
        const accuracy = hits / cases;
        const baseRate = table.baseRate(dir, target, hold, decisionIndex);
        if (accuracy - baseRate < cfg.baseRateMargin) continue;
        const claim: Claim = {
          dir,
          targetPct: target,
          holdDays: hold,
          hits,
          cases,
          accuracy,
          lowerBound: wilsonLower(hits, cases, cfg.z),
          baseRate,
        };
        if (!best || better(claim, best)) best = claim;
      }
    }
  }
  return best;
}

/** Higher accuracy, then lower base rate, then more cases. */
function better(a: Claim, b: Claim): boolean {
  if (a.accuracy !== b.accuracy) return a.accuracy > b.accuracy;
  if (a.baseRate !== b.baseRate) return a.baseRate < b.baseRate;
  return a.cases > b.cases;
}
