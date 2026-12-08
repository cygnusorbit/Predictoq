import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@/scanner/config";
import { positioningChange, storageSurprise } from "@/scanner/features";
import { rollAdjusted } from "@/scanner/futures";
import { checkFutures } from "@/scanner/futuresChecks";
import { buildFeatures, FUTURES_MARKETS } from "@/scanner/markets";
import { buildOutcomeTable } from "@/scanner/table";
import { effectiveTargetPct, targetGrid, volSeries } from "@/scanner/targets";
import { series, weekdays, weeklyDates } from "@/scanner/testdata";
import type { Point } from "@/scanner/types";
import { walkForward } from "@/scanner/walkforward";

const vcfg = { ...DEFAULT_CONFIG, targetMode: "vol" as const };

describe("rollAdjusted", () => {
  const dates = weekdays("2020-01-06", 10);
  it("treats the contract switch as flat, not as a 2 percent jump", () => {
    const c2 = series(dates, () => 102);
    const c1 = series(dates, (i) => (i < 5 ? 100 : 102));
    const r = rollAdjusted(c1, c2);
    expect(r.rolls).toEqual([dates[5]]);
    expect(r.series[5]!.value).toBeCloseTo(100, 9);
    expect(r.series).toHaveLength(10);
  });
  it("keeps a real move when the months are almost equal", () => {
    const r = rollAdjusted(series(dates, (i) => (i < 5 ? 100 : 102)), series(dates, () => 100.1));
    expect(r.rolls).toEqual([]);
    expect(r.series[9]!.value).toBeCloseTo(102, 9);
  });
  it("returns nothing for empty input", () => {
    expect(rollAdjusted([], [])).toEqual({ series: [], rolls: [] });
  });
});

describe("volatility targets", () => {
  const p: Point[] = series(weekdays("2020-01-06", 60), (i) => 100 * (1 + 0.01 * ((i % 2) * 2 - 1)));
  const v = volSeries(p, 20);
  it("is unknown until the window is full", () => {
    expect(v[10]).toBeNull();
    expect(v[30]).toBeGreaterThan(1.9);
    expect(v[30]).toBeLessThan(2.1);
  });
  it("scales the target by volatility and the square root of the hold", () => {
    expect(effectiveTargetPct(vcfg, v, 30, 1, 4)).toBeCloseTo(v[30]! * 2, 9);
    expect(effectiveTargetPct(vcfg, v, 10, 1, 4)).toBeNull();
    expect(effectiveTargetPct(DEFAULT_CONFIG, v, 10, 3, 4)).toBe(3);
    expect(targetGrid(vcfg)).toEqual(vcfg.volTargets);
  });
  it("leaves outcomes unknown where volatility is unknown", () => {
    const t = buildOutcomeTable(p, vcfg);
    expect(t.outcomeAt("long", 0.5, 3, 5)).toBeNull();
    expect(t.outcomeAt("long", 0.5, 3, 30)).not.toBeNull();
  });
});

describe("new inputs", () => {
  it("positioning change is the four-week move over open interest, in points", () => {
    const wk = weeklyDates("2023-01-03", 60);
    const net = series(wk, (i) => 1000 + i * 100);
    expect(positioningChange(net, series(wk, () => 10000), wk[40]!, 4)).toBeCloseTo(4, 9);
    expect(positioningChange(net, [], wk[40]!, 4)).toBeNull();
  });
  it("storage surprise is near zero for a steady build", () => {
    const stocks = series(weeklyDates("2016-01-05", 400), (i) => 1000 + i * 2);
    const s = storageSurprise(stocks, "2023-06-06", 5);
    expect(s).not.toBeNull();
    expect(Math.abs(s!)).toBeLessThan(0.2);
  });
});

describe("extended features and walk-forward", () => {
  const bd = weekdays("2000-01-03", 6500);
  const px = series(bd, (i) => 50 + 10 * Math.sin(i / 40) + (i % 7) * 0.1);
  const data: Record<string, Point[]> = {
    WTI_SPOT: px,
    FUT_WTI_C1: series(bd, (i) => px[i]!.value + 0.2),
    FUT_WTI_C2: series(bd, (i) => px[i]!.value + 0.6),
    WTI_FUT_ADJ: px,
    CRUDE_STOCKS_US: series(weeklyDates("1999-12-31", 1000), (i) => 300000 + 5000 * Math.sin(i / 8)),
    CFTC_WTI_NONCOMM_NET: series(weeklyDates("1999-12-28", 1000), (i) => 100000 + 20000 * Math.sin(i / 10)),
    CFTC_WTI_OPEN_INTEREST: series(weeklyDates("1999-12-28", 1000), () => 500000),
  };
  const ecfg = { ...DEFAULT_CONFIG, featureSet: "extended" as const };
  const market = FUTURES_MARKETS[0]!;

  it("adds basis, spread, positioning change and storage surprise", () => {
    const fv = buildFeatures(market, data, 4000, ecfg);
    expect(fv?.values).toHaveLength(8);
    expect(fv!.values[4]).toBeCloseTo((0.2 / (px[4000]!.value + 0.2)) * 100, 9);
    expect(fv!.values[5]).toBeCloseTo((0.4 / (px[4000]!.value + 0.2)) * 100, 9);
  });
  it("keeps four inputs in base mode and returns null when open interest is missing", () => {
    expect(buildFeatures(market, data, 4000, DEFAULT_CONFIG)!.values).toHaveLength(4);
    expect(buildFeatures(market, { ...data, CFTC_WTI_OPEN_INTEREST: [] }, 4000, ecfg)).toBeNull();
  });
  it("runs the unseen-day test with extended inputs and volatility targets", () => {
    const wf = walkForward(market, data, { ...ecfg, targetMode: "vol", testYears: 2, minCases: 10 }, 15);
    expect(wf.tested).toBeGreaterThan(100);
  });
});

describe("checkFutures", () => {
  it("fails on empty data and passes tidy data on the basic checks", () => {
    expect(checkFutures("empty", [], [], []).passed).toBe(false);
    const bd = weekdays("2000-01-03", 3000);
    const c1 = series(bd, (i) => 50 + (i % 9));
    const r = checkFutures("tidy", c1, series(bd, (i) => 51 + (i % 9)), c1);
    expect(r.checks.find((c) => c.name === "All prices positive")?.ok).toBe(true);
    expect(r.checks.find((c) => c.name === "Front month close to spot")?.ok).toBe(true);
  });
});
