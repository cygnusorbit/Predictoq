import { outcome } from "@/scanner/outcome";
import { effectiveTargetPct, targetGrid, volSeries } from "@/scanner/targets";
import type { Direction, Point, ScannerConfig } from "@/scanner/types";

export type OutcomeTable = {
  prices: Point[];
  /** Row index of a date, or -1. */
  indexOf(date: string): number;
  /** Same as outcome(), read from the precomputed table. The grid must come from the config used to build it. */
  outcomeAt(dir: Direction, targetPct: number, holdDays: number, index: number): boolean | null;
  /** Same as baseRate(), read from prefix sums. */
  baseRate(dir: Direction, targetPct: number, holdDays: number, upToIndex: number): number;
};

type Cell = { out: Int8Array; knownPre: Int32Array; hitPre: Int32Array };

const key = (dir: Direction, target: number, hold: number) => `${dir}|${target}|${hold}`;

/**
 * Precomputes every outcome for the config's target and hold grid, so a walk-forward over thousands of days
 * does not rescan the price history each time. The configured cost is added to each target.
 */
export function buildOutcomeTable(prices: Point[], cfg: ScannerConfig): OutcomeTable {
  const n = prices.length;
  const cells = new Map<string, Cell>();
  const vol = cfg.targetMode === "vol" ? volSeries(prices, cfg.volWindow) : [];
  for (const dir of ["long", "short"] as Direction[]) {
    for (const target of targetGrid(cfg)) {
      for (const hold of cfg.holds) {
        const out = new Int8Array(n);
        const knownPre = new Int32Array(n + 1);
        const hitPre = new Int32Array(n + 1);
        for (let i = 0; i < n; i++) {
          const goal = effectiveTargetPct(cfg, vol, i, target, hold);
          const r = goal === null ? null : outcome(prices, i, dir, goal, hold);
          out[i] = r === null ? -1 : r ? 1 : 0;
          knownPre[i + 1] = knownPre[i]! + (r === null ? 0 : 1);
          hitPre[i + 1] = hitPre[i]! + (r ? 1 : 0);
        }
        cells.set(key(dir, target, hold), { out, knownPre, hitPre });
      }
    }
  }
  const dateIndex = new Map(prices.map((p, i) => [p.date, i]));
  return {
    prices,
    indexOf: (date) => dateIndex.get(date) ?? -1,
    outcomeAt: (dir, target, hold, index) => {
      const cell = cells.get(key(dir, target, hold));
      if (!cell || index < 0 || index >= n) return null;
      const v = cell.out[index]!;
      return v < 0 ? null : v === 1;
    },
    baseRate: (dir, target, hold, upToIndex) => {
      const cell = cells.get(key(dir, target, hold));
      const last = upToIndex - 1 - hold;
      if (!cell || last < 0) return 0;
      const end = Math.min(last, n - 1) + 1;
      const known = cell.knownPre[end]!;
      return known === 0 ? 0 : cell.hitPre[end]! / known;
    },
  };
}
