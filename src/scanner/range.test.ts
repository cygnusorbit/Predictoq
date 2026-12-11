import { describe, expect, it } from "vitest";
import {
  ewmaVol,
  forecastDays,
  hReturn,
  intervalScore,
  logPrices,
  normalBand,
  quantile,
  rangeTest,
  rollingVol,
  wilsonInterval,
} from "@/scanner/range";
import type { Point } from "@/scanner/types";

/** Seeded random numbers, so every run sees the same series. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s + 0.5) / 4294967296;
  };
}
function normal(u: () => number): number {
  return Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
}

/** Business days from 2004, with daily volatility from `volOf(i)`. */
function series(days: number, volOf: (i: number) => number, seed = 7): Point[] {
  const u = rng(seed);
  const out: Point[] = [];
  const d = new Date(Date.UTC(2004, 0, 1));
  let price = 50;
  for (let i = 0; out.length < days; i++) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    price *= Math.exp(volOf(out.length) * normal(u));
    out.push({ date: d.toISOString().slice(0, 10), value: price });
  }
  return out;
}

/** Calm and stormy spells that last months, as real markets do (volatility clusters). */
const regimes = (i: number): number => (Math.floor(i / 120) % 3 === 0 ? 0.035 : 0.012);

describe("range forecast building blocks", () => {
  it("skips moves through a price at or below zero", () => {
    const lp = logPrices([10, 12, -3, 11, 12].map((value, i) => ({ date: `2020-04-0${i + 1}`, value })));
    expect(hReturn(lp, 0, 1)).toBeCloseTo(Math.log(1.2));
    expect(hReturn(lp, 1, 1)).toBeNull();
    expect(hReturn(lp, 0, 4)).toBeNull();
    expect(hReturn(lp, 3, 1)).toBeCloseTo(Math.log(12 / 11));
  });

  it("uses only prices up to the forecast day (changing later prices changes nothing)", () => {
    const base = series(400, () => 0.02);
    const poisoned = base.map((p, i) => (i > 300 ? { ...p, value: p.value * 5 } : p));
    const a = ewmaVol(logPrices(base));
    const b = ewmaVol(logPrices(poisoned));
    const ra = rollingVol(logPrices(base));
    const rb = rollingVol(logPrices(poisoned));
    for (let t = 0; t <= 300; t++) {
      expect(Number.isNaN(a[t]!) ? "nan" : a[t]).toEqual(Number.isNaN(b[t]!) ? "nan" : b[t]);
      expect(Number.isNaN(ra[t]!) ? "nan" : ra[t]).toEqual(Number.isNaN(rb[t]!) ? "nan" : rb[t]);
    }
  });

  it("scales a normal band with the square root of the horizon", () => {
    const one = normalBand(0.02, 1, 0.8)!;
    const four = normalBand(0.02, 4, 0.8)!;
    expect(one.hi).toBeCloseTo(1.2816 * 0.02, 4);
    expect(four.hi / one.hi).toBeCloseTo(2, 6);
    expect(normalBand(Number.NaN, 1, 0.5)).toBeNull();
  });

  it("scores a band: width, plus a penalty for a miss", () => {
    const band = { lo: -1, hi: 1 };
    expect(intervalScore(band, 0, 0.8)).toBe(2);
    // alpha 0.2: penalty 10 times the miss.
    expect(intervalScore(band, 1.5, 0.8)).toBeCloseTo(2 + 10 * 0.5);
    expect(intervalScore(band, -3, 0.5)).toBeCloseTo(2 + 4 * 2);
  });

  it("reads quantiles and a Wilson interval", () => {
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(quantile([0, 10], 0.25)).toBe(2.5);
    const ci = wilsonInterval(0.8, 100);
    expect(ci.lo).toBeLessThan(0.8);
    expect(ci.hi).toBeGreaterThan(0.8);
    expect(wilsonInterval(0.8, 10000).hi - wilsonInterval(0.8, 10000).lo).toBeLessThan(ci.hi - ci.lo);
  });
});

describe("Gate C verdict", () => {
  it("calls a market with too little history short history", () => {
    expect(rangeTest("CORN", series(6 * 261, () => 0.01)).verdict).toBe("short history");
  });

  it("passes when volatility clusters and the bands follow it, and the naive band does worse", () => {
    const r = rangeTest("SIM", series(16 * 261, regimes));
    expect(r.verdict).toBe("pass");
    const one = r.horizons.find((x) => x.h === 1)!;
    expect(one.method).not.toBe("naive");
    expect(one.gain).toBeGreaterThan(0.05);
    // The naive band ignores today's volatility: too wide in calm spells, too narrow in stormy ones.
    const naive = r.records.filter((x) => x.method === "naive" && x.h === 1 && x.date >= r.splitDate!);
    const calm = naive.filter((x) => x.vol < 0.02);
    const stormy = naive.filter((x) => x.vol > 0.025);
    const cov = (rows: typeof naive) => rows.filter((x) => x.inside[0.8]).length / rows.length;
    expect(cov(calm)).toBeGreaterThan(0.9);
    expect(cov(stormy)).toBeLessThan(0.7);
  }, 120_000);

  it("fails when the bands are badly off (fat-tailed jumps the normal bands miss and vol does not predict)", () => {
    // Mostly quiet days with rare large jumps: volatility right now says little about the next day.
    const u = rng(11);
    const prices: Point[] = [];
    const d = new Date(Date.UTC(2004, 0, 1));
    let price = 50;
    while (prices.length < 16 * 261) {
      d.setUTCDate(d.getUTCDate() + 1);
      if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
      const jump = u() < 0.04 ? (u() < 0.5 ? -1 : 1) * 0.12 : 0;
      price *= Math.exp(0.002 * normal(u) + jump);
      prices.push({ date: d.toISOString().slice(0, 10), value: price });
    }
    expect(rangeTest("JUMPY", prices).verdict).not.toBe("pass");
  }, 120_000);

  it("does not pass when volatility never changes (nothing to gain over the plain band)", () => {
    const r = rangeTest("FLAT", series(16 * 261, () => 0.02));
    expect(r.verdict).not.toBe("pass");
    expect(Math.abs(r.horizons.find((x) => x.h === 1)!.gain)).toBeLessThan(0.05);
  }, 120_000);

  it("only forecasts days inside the test period", () => {
    const p = series(16 * 261, () => 0.01);
    const days = forecastDays(p, 5, "2018-01-01");
    expect(days.every((d) => d.date >= "2018-01-01")).toBe(true);
    expect(new Set(days.map((d) => d.method))).toEqual(new Set(["ewma", "rolling", "scaled", "naive"]));
  }, 120_000);
});
