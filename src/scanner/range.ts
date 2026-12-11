import { mean } from "@/scanner/stats";
import type { Point } from "@/scanner/types";

/**
 * Gate C, range forecast test (claude/predictor-gate-c.md, rules fixed 2026-12-11). Pure functions only.
 * A range forecast is a band for the log return from close t to close t+h; it says nothing about direction.
 * A forecast made at day t uses prices up to day t only.
 */

export const LEVELS = [0.5, 0.8] as const;
export type Level = (typeof LEVELS)[number];
export const HORIZONS = [1, 5, 20] as const;
/** Horizons the verdict uses; 20 days is reported only. */
export const VERDICT_HORIZONS = [1, 5] as const;
export const METHODS = ["ewma", "rolling", "scaled"] as const;
export type Method = (typeof METHODS)[number] | "naive";

export const EWMA_LAMBDA = 0.94;
export const ROLLING_DAYS = 20;
/** Years of past h-day returns used by the scaled-history method and the naive benchmark. */
export const LOOKBACK_YEARS = 5;
/** Fewest past returns a quantile band may be built from. */
export const MIN_SAMPLES = 250;
export const TEST_YEARS = 10;
/** Score gain over the naive benchmark needed to pass. */
export const MIN_GAIN = 0.05;
/** z for the 99% Wilson interval of coverage. */
export const Z99 = 2.5758;

/** Normal quantile for the upper edge of a central band (0.5 -> 0.6745, 0.8 -> 1.2816). */
const Z_CENTRAL: Record<Level, number> = { 0.5: 0.6744897501960817, 0.8: 1.2815515655446004 };

export type Band = { lo: number; hi: number };

/** Positions of a series sorted by date; prices at or below zero are kept as null (no log return through them). */
export function logPrices(prices: Point[]): (number | null)[] {
  return prices.map((p) => (p.value > 0 ? Math.log(p.value) : null));
}

/** h-day log return starting at index s, or null when a price is missing or not positive. */
export function hReturn(lp: (number | null)[], s: number, h: number): number | null {
  const a = lp[s];
  const b = lp[s + h];
  if (a === null || a === undefined || b === null || b === undefined) return null;
  // A non-positive price anywhere inside the window makes the move meaningless as a log return.
  for (let i = s + 1; i < s + h; i++) if (lp[i] === null) return null;
  return b - a;
}

/** Daily volatility by EWMA (RiskMetrics), seeded with the variance of the first ROLLING_DAYS returns. NaN until seeded. */
export function ewmaVol(lp: (number | null)[], lambda = EWMA_LAMBDA): number[] {
  const out = new Array<number>(lp.length).fill(Number.NaN);
  const seed: number[] = [];
  let v = Number.NaN;
  for (let t = 1; t < lp.length; t++) {
    const r = hReturn(lp, t - 1, 1);
    if (r === null) {
      out[t] = Number.isNaN(v) ? Number.NaN : Math.sqrt(v);
      continue;
    }
    if (Number.isNaN(v)) {
      seed.push(r);
      if (seed.length === ROLLING_DAYS) v = mean(seed.map((x) => x * x));
    } else v = lambda * v + (1 - lambda) * r * r;
    out[t] = Number.isNaN(v) ? Number.NaN : Math.sqrt(v);
  }
  return out;
}

/** Standard deviation of the last `days` daily returns ending at t (mean taken as zero). NaN when fewer are known. */
export function rollingVol(lp: (number | null)[], days = ROLLING_DAYS): number[] {
  const out = new Array<number>(lp.length).fill(Number.NaN);
  for (let t = days; t < lp.length; t++) {
    let sum = 0;
    let n = 0;
    for (let i = t - days + 1; i <= t; i++) {
      const r = hReturn(lp, i - 1, 1);
      if (r !== null) {
        sum += r * r;
        n += 1;
      }
    }
    if (n === days) out[t] = Math.sqrt(sum / n);
  }
  return out;
}

/** Normal band from a daily volatility, scaled to h days. */
export function normalBand(sigma: number, h: number, level: Level): Band | null {
  if (!Number.isFinite(sigma) || sigma <= 0) return null;
  const w = Z_CENTRAL[level] * sigma * Math.sqrt(h);
  return { lo: -w, hi: w };
}

/** Empirical quantile (linear between order statistics) of sorted values. */
export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return Number.NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function quantileBand(sorted: number[], level: Level, scale = 1): Band | null {
  if (sorted.length < MIN_SAMPLES) return null;
  return { lo: quantile(sorted, (1 - level) / 2) * scale, hi: quantile(sorted, (1 + level) / 2) * scale };
}

/** Index of the first day at or after `date` minus `years`. */
function startIndex(dates: string[], t: number, years: number): number {
  const d = new Date(`${dates[t]}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  const from = d.toISOString().slice(0, 10);
  let lo = 0;
  let hi = t;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid]! < from) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Past h-day returns known by day t (start s with s + h <= t) inside the lookback, sorted.
 * With `vol`, each return is divided by the volatility on its own start day (the scaled-history method).
 */
export function pastReturns(lp: (number | null)[], dates: string[], t: number, h: number, vol?: number[]): number[] {
  const out: number[] = [];
  for (let s = startIndex(dates, t, LOOKBACK_YEARS); s + h <= t; s++) {
    const r = hReturn(lp, s, h);
    if (r === null) continue;
    if (vol) {
      const v = vol[s]!;
      if (!Number.isFinite(v) || v <= 0) continue;
      out.push(r / (v * Math.sqrt(h)));
    } else out.push(r);
  }
  return out.sort((a, b) => a - b);
}

/** Interval score (Gneiting and Raftery 2007) for a central band with miss chance alpha. Lower is better. */
export function intervalScore(band: Band, y: number, level: Level): number {
  const alpha = 1 - level;
  return band.hi - band.lo + (y < band.lo ? (2 / alpha) * (band.lo - y) : 0) + (y > band.hi ? (2 / alpha) * (y - band.hi) : 0);
}

/** 99% Wilson interval of a share, with `n` the effective number of independent cases. */
export function wilsonInterval(share: number, n: number, z = Z99): { lo: number; hi: number } {
  if (n <= 0) return { lo: 0, hi: 1 };
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = share + z2 / (2 * n);
  const margin = z * Math.sqrt((share * (1 - share)) / n + z2 / (4 * n * n));
  return { lo: Math.max(0, (centre - margin) / denom), hi: Math.min(1, (centre + margin) / denom) };
}

export type DayRecord = {
  date: string;
  h: number;
  method: Method;
  /** Today's EWMA daily volatility, used to split calm and volatile days. */
  vol: number;
  outcome: number;
  bands: Record<Level, Band>;
  inside: Record<Level, boolean>;
  /** Mean interval score over the two levels. */
  score: number;
};

/** Every method's forecast for every test day with a known outcome, for one market and horizon. */
export function forecastDays(prices: Point[], h: number, testFrom: string): DayRecord[] {
  const lp = logPrices(prices);
  const dates = prices.map((p) => p.date);
  const ewma = ewmaVol(lp);
  const roll = rollingVol(lp);
  const out: DayRecord[] = [];
  for (let t = 0; t + h < prices.length; t++) {
    if (dates[t]! < testFrom) continue;
    const y = hReturn(lp, t, h);
    const vol = ewma[t]!;
    if (y === null || !Number.isFinite(vol) || vol <= 0) continue;
    const scaledPast = pastReturns(lp, dates, t, h, ewma);
    const rawPast = pastReturns(lp, dates, t, h);
    const make = (level: Level, method: Method): Band | null => {
      if (method === "ewma") return normalBand(vol, h, level);
      if (method === "rolling") return normalBand(roll[t]!, h, level);
      if (method === "scaled") return quantileBand(scaledPast, level, vol * Math.sqrt(h));
      return quantileBand(rawPast, level);
    };
    for (const method of [...METHODS, "naive" as const]) {
      const b50 = make(0.5, method);
      const b80 = make(0.8, method);
      if (!b50 || !b80) continue;
      out.push({
        date: dates[t]!,
        h,
        method,
        vol,
        outcome: y,
        bands: { 0.5: b50, 0.8: b80 },
        inside: { 0.5: y >= b50.lo && y <= b50.hi, 0.8: y >= b80.lo && y <= b80.hi },
        score: (intervalScore(b50, y, 0.5) + intervalScore(b80, y, 0.8)) / 2,
      });
    }
  }
  return out;
}

export type CoverageCheck = { level: Level; group: "all" | "calm" | "volatile"; days: number; effective: number; coverage: number; lo: number; hi: number; ok: boolean };
export type HorizonResult = {
  h: number;
  method: Method;
  /** Mean interval score of each method on the older half (how the method was chosen). */
  selection: Record<Method, number>;
  judgedDays: number;
  score: number;
  naiveScore: number;
  gain: number;
  checks: CoverageCheck[];
  coverageOk: boolean;
  allOk: boolean;
  gainOk: boolean;
};

function coverage(rows: DayRecord[], level: Level, group: CoverageCheck["group"], h: number): CoverageCheck {
  const days = rows.length;
  const share = days === 0 ? 0 : rows.filter((r) => r.inside[level]).length / days;
  // Overlapping h-day windows are not independent: count about one independent case per h days.
  const effective = Math.floor(days / h);
  const ci = wilsonInterval(share, effective);
  return { level, group, days, effective, coverage: share, lo: ci.lo, hi: ci.hi, ok: effective > 0 && level >= ci.lo && level <= ci.hi };
}

/** Chooses the method on the older half and judges it on the newer half, as the rules say. */
export function judgeHorizon(records: DayRecord[], h: number, splitDate: string): HorizonResult | null {
  const older = records.filter((r) => r.date < splitDate);
  const newer = records.filter((r) => r.date >= splitDate);
  const selection = {} as Record<Method, number>;
  for (const m of [...METHODS, "naive" as const]) selection[m] = mean(older.filter((r) => r.method === m).map((r) => r.score));
  const candidates = METHODS.filter((m) => older.some((r) => r.method === m));
  if (candidates.length === 0) return null;
  const method = candidates.reduce((best, m) => (selection[m] < selection[best] ? m : best));
  const judged = newer.filter((r) => r.method === method);
  const naiveRows = newer.filter((r) => r.method === "naive");
  if (judged.length === 0 || naiveRows.length === 0) return null;
  const sortedVol = judged.map((r) => r.vol).sort((a, b) => a - b);
  const medianVol = quantile(sortedVol, 0.5);
  const calm = judged.filter((r) => r.vol <= medianVol);
  const volatile = judged.filter((r) => r.vol > medianVol);
  const checks: CoverageCheck[] = [];
  for (const level of LEVELS) {
    checks.push(coverage(judged, level, "all", h), coverage(calm, level, "calm", h), coverage(volatile, level, "volatile", h));
  }
  const score = mean(judged.map((r) => r.score));
  // Compare with the naive benchmark on the same days only.
  const days = new Set(judged.map((r) => r.date));
  const naiveScore = mean(naiveRows.filter((r) => days.has(r.date)).map((r) => r.score));
  const gain = naiveScore > 0 ? 1 - score / naiveScore : 0;
  const coverageOk = checks.filter((c) => c.group === "all").every((c) => c.ok);
  const allOk = checks.every((c) => c.ok);
  return { h, method, selection, judgedDays: judged.length, score, naiveScore, gain, checks, coverageOk, allOk, gainOk: gain >= MIN_GAIN };
}

export type Verdict = "pass" | "weak" | "fail" | "short history";
export type MarketResult = { market: string; first: string | null; last: string | null; testFrom: string | null; splitDate: string | null; horizons: HorizonResult[]; verdict: Verdict; records: DayRecord[] };

const yearsBefore = (date: string, years: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
};

/** The whole Gate C test for one market. Needs TEST_YEARS plus LOOKBACK_YEARS of prices. */
export function rangeTest(market: string, prices: Point[]): MarketResult {
  const sorted = [...prices].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const first = sorted[0]?.date ?? null;
  const last = sorted[sorted.length - 1]?.date ?? null;
  if (!first || !last || first > yearsBefore(last, TEST_YEARS + LOOKBACK_YEARS)) {
    return { market, first, last, testFrom: null, splitDate: null, horizons: [], verdict: "short history", records: [] };
  }
  const testFrom = yearsBefore(last, TEST_YEARS);
  const splitDate = yearsBefore(last, TEST_YEARS / 2);
  const horizons: HorizonResult[] = [];
  const records: DayRecord[] = [];
  for (const h of HORIZONS) {
    const days = forecastDays(sorted, h, testFrom);
    records.push(...days);
    const r = judgeHorizon(days, h, splitDate);
    if (r) horizons.push(r);
  }
  const judged = VERDICT_HORIZONS.map((h) => horizons.find((r) => r.h === h));
  let verdict: Verdict = "fail";
  if (judged.every((r) => r && r.allOk && r.gainOk)) verdict = "pass";
  else if (judged.every((r) => r && r.coverageOk)) verdict = "weak";
  return { market, first, last, testFrom, splitDate, horizons, verdict, records };
}
