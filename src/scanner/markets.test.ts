import { describe, it, expect } from "vitest";
import { MARKETS, buildFeatures } from "@/scanner/markets";
import { DEFAULT_CONFIG } from "@/scanner/config";
import { series, weekdays, weeklyDates } from "@/scanner/testdata";
import type { Point } from "@/scanner/types";

const wti = MARKETS.find((m) => m.code === "WTI")!;
const days = weekdays("2019-01-02", 1900);
const prices = series(days, (i) => 60 + Math.sin(i / 30) * 10 + i * 0.001);
const stocks = series(weeklyDates("2019-01-04", 400), (i) => 400000 + Math.sin(i / 8) * 20000);
const cftc = series(weeklyDates("2019-01-01", 400), (i) => 100000 + Math.cos(i / 9) * 30000);

function data(extra: Record<string, Point[]> = {}) {
  return { WTI_SPOT: prices, CRUDE_STOCKS_US: stocks, CFTC_WTI_NONCOMM_NET: cftc, ...extra };
}

describe("markets", () => {
  it("defines WTI, HENRY_HUB and CORN", () => {
    expect(MARKETS.map((m) => m.code)).toEqual(["WTI", "HENRY_HUB", "CORN"]);
  });
  it("a day with all inputs returns four finite values", () => {
    const v = buildFeatures(wti, data(), 1500, DEFAULT_CONFIG);
    expect(v).not.toBeNull();
    expect(v!.values).toHaveLength(4);
    expect(v!.values.every((x) => Number.isFinite(x))).toBe(true);
    expect(v!.date).toBe(days[1500]);
  });
  it("a missing weekly series returns null", () => {
    expect(buildFeatures(wti, data({ CRUDE_STOCKS_US: [] }), 1500, DEFAULT_CONFIG)).toBeNull();
  });
  it("a weekly value released after the decision day is ignored", () => {
    const decision = days[1500]!;
    const late: Point = { date: decision, value: 999999 };
    const without = buildFeatures(wti, data(), 1500, DEFAULT_CONFIG);
    const withLate = buildFeatures(wti, data({ CRUDE_STOCKS_US: [...stocks, late] }), 1500, DEFAULT_CONFIG);
    expect(withLate).toEqual(without);
  });
});
