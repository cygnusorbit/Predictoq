import { wilsonLower } from "@/scanner/stats";
import { targetGrid } from "@/scanner/targets";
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

type Candidate = { dir: Direction; target: number; hold: number; hits: number; cases: number; baseRate: number };

function count(table: OutcomeTable, indices: number[], dir: Direction, target: number, hold: number) {
  let cases = 0;
  let hits = 0;
  for (const i of indices) {
    const r = table.outcomeAt(dir, target, hold, i);
    if (r === null) continue;
    cases++;
    if (r) hits++;
  }
  return { cases, hits };
}

const accuracyOf = (c: { hits: number; cases: number }) => (c.cases === 0 ? 0 : c.hits / c.cases);

/** Higher accuracy, then lower base rate, then more cases. */
function better(a: Candidate, b: Candidate): boolean {
  const accA = accuracyOf(a);
  const accB = accuracyOf(b);
  if (accA !== accB) return accA > accB;
  if (a.baseRate !== b.baseRate) return a.baseRate < b.baseRate;
  return a.cases > b.cases;
}

/**
 * Best claim for a decision day, or null. For each direction, target and hold, accuracy is the share of
 * similar past days (with outcomes already known on the decision day) that reached the target within the hold.
 * A claim needs enough cases and must beat the base rate by the configured margin.
 * In "split" mode the target and hold are picked on the older half of the similar days and the claim reports
 * the newer half's accuracy, so the pick cannot flatter itself.
 */
export function makeClaim(
  table: OutcomeTable,
  similarByHold: Record<number, FeatureVector[]>,
  decisionIndex: number,
  cfg: ScannerConfig,
): Claim | null {
  const split = cfg.selection === "split";
  const minPick = split ? Math.ceil(cfg.minCases / 2) : cfg.minCases;
  let best: Candidate | null = null;
  let bestNewer: number[] = [];

  for (const hold of cfg.holds) {
    const similar = similarByHold[hold] ?? [];
    const all = similar.map((v) => table.indexOf(v.date)).filter((i) => i >= 0 && i + 1 + hold <= decisionIndex);
    if (all.length < (split ? minPick + cfg.minCases : cfg.minCases)) continue;
    const sorted = [...all].sort((a, b) => a - b);
    const mid = split ? Math.floor(sorted.length / 2) : 0;
    const pickSet = split ? sorted.slice(0, mid) : all;
    const confirmSet = split ? sorted.slice(mid) : all;
    if (confirmSet.length < cfg.minCases) continue;

    for (const dir of ["long", "short"] as Direction[]) {
      for (const target of targetGrid(cfg)) {
        const picked = count(table, pickSet, dir, target, hold);
        if (picked.cases < minPick) continue;
        const baseRate = table.baseRate(dir, target, hold, decisionIndex);
        if (accuracyOf(picked) - baseRate < cfg.baseRateMargin) continue;
        const cand: Candidate = { dir, target, hold, ...picked, baseRate };
        if (!best || better(cand, best)) {
          best = cand;
          bestNewer = confirmSet;
        }
      }
    }
  }
  if (!best) return null;

  const final = split ? count(table, bestNewer, best.dir, best.target, best.hold) : { cases: best.cases, hits: best.hits };
  if (final.cases < cfg.minCases) return null;
  const accuracy = accuracyOf(final);
  if (split && accuracy - best.baseRate < cfg.baseRateMargin) return null;
  return {
    dir: best.dir,
    targetPct: best.target,
    holdDays: best.hold,
    hits: final.hits,
    cases: final.cases,
    accuracy,
    lowerBound: wilsonLower(final.hits, final.cases, cfg.z),
    baseRate: best.baseRate,
  };
}
