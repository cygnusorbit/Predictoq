import { rollAdjusted } from "@/scanner/futures";
import type { Point } from "@/scanner/types";

export type FuturesCheck = {
  name: string;
  ok: boolean;
  detail: string;
};

export type FuturesCheckReport = { market: string; checks: FuturesCheck[]; passed: boolean };

const dayDiff = (a: string, b: string) => Math.abs((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
const median = (xs: number[]) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

/**
 * Sanity checks on a futures history before it is trusted. All checks only read the numbers.
 * Failing a check does not stop a run by itself, the script prints it so the owner can judge.
 */
export function checkFutures(market: string, c1: Point[], c2: Point[], spot: Point[], expectRollsPerYear = 12): FuturesCheckReport {
  const checks: FuturesCheck[] = [];
  const add = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });

  add("Has data", c1.length > 1000 && c2.length > 1000, `front ${c1.length} rows, second ${c2.length} rows`);
  if (c1.length === 0) return { market, checks, passed: false };

  const unsorted = c1.some((p, i) => i > 0 && p.date <= c1[i - 1]!.date);
  add("Dates strictly increasing", !unsorted, unsorted ? "dates repeat or go backwards" : "yes");

  const nonPositive = c1.filter((p) => !(p.value > 0)).length + c2.filter((p) => !(p.value > 0)).length;
  add("All prices positive", nonPositive === 0, `${nonPositive} rows with zero or negative price`);

  let longGaps = 0;
  let longest = 0;
  for (let i = 1; i < c1.length; i++) {
    const g = dayDiff(c1[i]!.date, c1[i - 1]!.date);
    if (g > 5) longGaps++;
    longest = Math.max(longest, g);
  }
  add("No long gaps", longGaps <= 3, `${longGaps} gaps over 5 days, longest ${longest} days`);

  const c2Dates = new Set(c2.map((p) => p.date));
  const missingSecond = c1.filter((p) => !c2Dates.has(p.date)).length;
  add("Second month present on the same days", missingSecond / c1.length < 0.02, `${missingSecond} front days with no second month`);

  const byDate2 = new Map(c2.map((p) => [p.date, p.value]));
  const spreads: number[] = [];
  for (const p of c1) {
    const v2 = byDate2.get(p.date);
    if (v2 && p.value > 0) spreads.push(((v2 - p.value) / p.value) * 100);
  }
  const bigSpread = spreads.filter((x) => Math.abs(x) > 25).length;
  add("Spreads look sane", bigSpread <= 5, `median spread ${median(spreads).toFixed(2)}%, ${bigSpread} days with a spread over 25% (a few are normal, April 2020 for one)`);

  const jumps: string[] = [];
  for (let i = 1; i < c1.length; i++) {
    const a = c1[i - 1]!.value;
    const b = c1[i]!.value;
    if (a > 0 && Math.abs(Math.log(b / a)) > 0.25) jumps.push(c1[i]!.date);
  }
  add("Few giant one-day jumps (over 25%)", jumps.length <= 12, `${jumps.length} days${jumps.length ? `, first ${jumps.slice(0, 5).join(", ")}` : ""}`);

  const { series: adj, rolls } = rollAdjusted(c1, c2);
  const years = (Date.parse(`${c1[c1.length - 1]!.date}T00:00:00Z`) - Date.parse(`${c1[0]!.date}T00:00:00Z`)) / (365.25 * 86_400_000);
  const perYear = years > 0 ? rolls.length / years : 0;
  add("Roll days found about monthly", perYear > expectRollsPerYear * 0.4 && perYear <= expectRollsPerYear * 1.05, `${rolls.length} rolls, ${perYear.toFixed(1)} per year (expect up to ${expectRollsPerYear})`);
  const usable = c1.filter((p) => p.value > 0 && (byDate2.get(p.date) ?? 0) > 0).length;
  add("Adjusted index is continuous", adj.length === usable, `${adj.length} index rows from ${usable} usable days`);

  const spotByDate = new Map(spot.map((p) => [p.date, p.value]));
  const gaps: number[] = [];
  for (const p of c1) {
    const s = spotByDate.get(p.date);
    if (s !== undefined && p.value > 0) gaps.push(Math.abs(p.value - s) / p.value);
  }
  const typical = median(gaps) * 100;
  add("Front month close to spot", gaps.length > 1000 && typical < 5, `${gaps.length} shared days, typical difference ${typical.toFixed(2)}%`);

  return { market, checks, passed: checks.every((c) => c.ok) };
}

export function formatCheckReport(r: FuturesCheckReport): string {
  return [`${r.market}: ${r.passed ? "all checks passed" : "SOME CHECKS FAILED"}`, ...r.checks.map((c) => `  ${c.ok ? "PASS" : "FAIL"}  ${c.name}: ${c.detail}`)].join("\n");
}
