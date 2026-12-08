import { addDays } from "@/scanner/availability";
import { percentileRank, mean } from "@/scanner/stats";
import type { Point } from "@/scanner/types";

/** Percent change from `days` rows earlier to the row at atIndex. */
export function pctChange(prices: Point[], atIndex: number, days: number): number | null {
  const now = prices[atIndex];
  const before = prices[atIndex - days];
  if (!now || !before || before.value === 0) return null;
  return ((now.value - before.value) / before.value) * 100;
}

function dayDiff(a: string, b: string): number {
  return Math.abs((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

function sameDateYearsAgo(date: string, years: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

/**
 * Latest weekly value versus the average of the same time of year in prior years,
 * in percent. Only points on or before the decision date are used.
 */
export function seasonalDeviation(weekly: Point[], decisionDate: string, years: number): number | null {
  const known = weekly.filter((p) => p.date <= decisionDate).sort((a, b) => a.date.localeCompare(b.date));
  const latest = known[known.length - 1];
  if (!latest) return null;
  const priors: number[] = [];
  for (let y = 1; y <= years; y++) {
    const target = sameDateYearsAgo(latest.date, y);
    let best: Point | undefined;
    for (const p of known) {
      if (p.date >= latest.date) continue;
      const diff = dayDiff(p.date, target);
      if (diff <= 4 && (!best || diff < dayDiff(best.date, target))) best = p;
    }
    if (best) priors.push(best.value);
  }
  if (priors.length < 3) return null;
  const avg = mean(priors);
  if (avg === 0) return null;
  return ((latest.value - avg) / avg) * 100;
}

/** Where the latest weekly value sits in its trailing range, 0 to 100. Null with under 1 year of history. */
export function positioningPercentile(weekly: Point[], decisionDate: string, years: number): number | null {
  const known = weekly.filter((p) => p.date <= decisionDate).sort((a, b) => a.date.localeCompare(b.date));
  const latest = known[known.length - 1];
  if (!latest) return null;
  const from = sameDateYearsAgo(latest.date, years);
  const windowPts = known.filter((p) => p.date > from);
  const first = windowPts[0];
  if (!first || first.date > addDays(latest.date, -365)) return null;
  return percentileRank(windowPts.map((p) => p.value), latest.value);
}
