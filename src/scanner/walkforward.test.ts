import { describe, it, expect } from "vitest";
import { walkForward } from "@/scanner/walkforward";
import { MARKETS } from "@/scanner/markets";
import { DEFAULT_CONFIG } from "@/scanner/config";
import { series, weekdays, weeklyDates } from "@/scanner/testdata";
import type { Point } from "@/scanner/types";

const wti = MARKETS.find((m) => m.code === "WTI")!;
const cfg = {
  ...DEFAULT_CONFIG,
  minCases: 3,
  baseRateMargin: -1,
  similarShare: 0.3,
  targets: [1],
  holds: [3],
  minHistoryYears: 2,
  testYears: 1,
  nearMissLow: 0,
  nearMissHigh: 0.98,
  threshold: 0.99,
};

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const days = weekdays("2019-01-02", 1900);
function makeData(poisonFrom?: number): Record<string, Point[]> {
  const r = rng(7);
  let px = 60;
  const prices = series(days, (i) => {
    px = Math.max(5, px + (r() - 0.5) * 2 + (poisonFrom !== undefined && i >= poisonFrom ? 25 : 0));
    return px;
  });
  const poisonDate = poisonFrom === undefined ? "9999-12-31" : days[poisonFrom]!;
  const weekly = (start: string, base: number) =>
    series(weeklyDates(start, 400), (i) => base + Math.sin(i / 8) * 1000).map((p) =>
      p.date >= poisonDate ? { ...p, value: p.value * 5 } : p,
    );
  return { WTI_SPOT: prices, CRUDE_STOCKS_US: weekly("2019-01-04", 400000), CFTC_WTI_NONCOMM_NET: weekly("2019-01-01", 100000) };
}

const P = 1800;

describe("walkForward", () => {
  const base = walkForward(wti, makeData(), cfg, "all");
  const poisoned = walkForward(wti, makeData(P), cfg, "all");

  it("produces records on synthetic data", () => {
    expect(base.records.length).toBeGreaterThan(20);
  });
  it("changing prices or weekly numbers after a test day does not change that day's claim", () => {
    const cutoff = days[P]!;
    const a = base.records.filter((r) => r.date < cutoff).map((r) => [r.date, r.claim]);
    const b = poisoned.records.filter((r) => r.date < cutoff).map((r) => [r.date, r.claim]);
    expect(a.length).toBeGreaterThan(10);
    expect(b).toEqual(a);
  });
  it("only days in the last testYears are tested", () => {
    const lastDate = days[days.length - 1]!;
    const first = new Date(`${lastDate}T00:00:00Z`);
    first.setUTCFullYear(first.getUTCFullYear() - cfg.testYears);
    const floor = first.toISOString().slice(0, 10);
    expect(base.records.every((r) => r.date >= floor)).toBe(true);
  });
  it("a market with under minHistoryYears of price history returns no records and is marked short history", () => {
    const short = makeData();
    short.WTI_SPOT = short.WTI_SPOT!.slice(0, 300);
    const res = walkForward(wti, short, { ...cfg, minHistoryYears: 10 }, "all");
    expect(res.shortHistory).toBe(true);
    expect(res.records).toHaveLength(0);
  });
  it("a claim above the maximum accuracy is logged but is not a signal", () => {
    const low = { ...cfg, threshold: 0.5, thresholdMax: 0.6 };
    const res = walkForward(wti, makeData(), low, "all");
    expect(res.records.length).toBeGreaterThan(20);
    expect(res.records.every((r) => r.signal === (r.claim.accuracy >= 0.5 && r.claim.accuracy <= 0.6))).toBe(true);
    expect(res.records.some((r) => r.claim.accuracy > 0.6 && !r.signal)).toBe(true);
  });
  it("near misses are flagged and are never signals", () => {
    const nm = base.records.filter((r) => r.nearMiss);
    expect(nm.length).toBeGreaterThan(0);
    expect(nm.every((r) => !r.signal)).toBe(true);
    expect(base.records.every((r) => r.signal === r.claim.accuracy >= cfg.threshold)).toBe(true);
  });
});
