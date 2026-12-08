import type { Direction, Point } from "@/scanner/types";

/**
 * Did a trade decided at decisionIndex reach the target within holdDays?
 * Entry is the next row's value. Null when there is not enough later data or the entry price is not positive.
 */
export function outcome(
  prices: Point[],
  decisionIndex: number,
  dir: Direction,
  targetPct: number,
  holdDays: number,
): boolean | null {
  const entryRow = prices[decisionIndex + 1];
  if (!entryRow || entryRow.value <= 0) return null;
  const lastIndex = decisionIndex + 1 + holdDays;
  if (lastIndex > prices.length - 1) return null;
  const entry = entryRow.value;
  const goal = dir === "long" ? entry * (1 + targetPct / 100) : entry * (1 - targetPct / 100);
  for (let i = decisionIndex + 2; i <= lastIndex; i++) {
    const v = prices[i]!.value;
    if (dir === "long" ? v >= goal : v <= goal) return true;
  }
  return false;
}

/** Share of days up to upToIndex whose outcome was fully known by upToIndex and hit the target. */
export function baseRate(
  prices: Point[],
  dir: Direction,
  targetPct: number,
  holdDays: number,
  upToIndex: number,
): number {
  let known = 0;
  let hits = 0;
  for (let i = 0; i + 1 + holdDays <= upToIndex; i++) {
    const r = outcome(prices, i, dir, targetPct, holdDays);
    if (r === null) continue;
    known++;
    if (r) hits++;
  }
  return known === 0 ? 0 : hits / known;
}
