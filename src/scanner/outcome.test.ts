import { describe, it, expect } from "vitest";
import { outcome, baseRate } from "@/scanner/outcome";
import { series, weekdays } from "@/scanner/testdata";

const dates = weekdays("2026-01-05", 40);

describe("outcome", () => {
  it("long hits when price reaches +3 percent inside the hold", () => {
    const prices = series(dates, (i) => (i === 5 ? 103.5 : 100));
    expect(outcome(prices, 0, "long", 3, 9)).toBe(true);
  });
  it("long misses when the move comes after the hold", () => {
    const prices = series(dates, (i) => (i === 20 ? 110 : 100));
    expect(outcome(prices, 0, "long", 3, 9)).toBe(false);
  });
  it("short mirrors long on the same series", () => {
    const prices = series(dates, (i) => (i === 5 ? 96 : 100));
    expect(outcome(prices, 0, "short", 3, 9)).toBe(true);
    expect(outcome(prices, 0, "long", 3, 9)).toBe(false);
  });
  it("returns null near the end of data", () => {
    const prices = series(dates, () => 100);
    expect(outcome(prices, 35, "long", 3, 9)).toBeNull();
  });
  it("entry is the next day, not the decision day", () => {
    const prices = series(dates, (i) => (i === 0 ? 100 : i === 1 ? 110 : 112));
    expect(outcome(prices, 0, "long", 3, 9)).toBe(false);
  });
  it("a non-positive entry price returns null", () => {
    const prices = series(dates, (i) => (i === 1 ? -5 : 100));
    expect(outcome(prices, 0, "long", 3, 9)).toBeNull();
  });
  it("baseRate on a flat series is 0", () => {
    const prices = series(dates, () => 100);
    expect(baseRate(prices, "long", 3, 5, 39)).toBe(0);
  });
  it("baseRate only counts outcomes fully known by upToIndex", () => {
    const prices = series(dates, (i) => (i >= 30 ? 200 : 100));
    expect(baseRate(prices, "long", 3, 5, 20)).toBe(0);
    expect(baseRate(prices, "long", 3, 5, 39)).toBeGreaterThan(0);
  });
});
