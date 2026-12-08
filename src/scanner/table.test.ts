import { describe, it, expect } from "vitest";
import { buildOutcomeTable } from "@/scanner/table";
import { outcome, baseRate } from "@/scanner/outcome";
import { DEFAULT_CONFIG } from "@/scanner/config";
import { series, weekdays } from "@/scanner/testdata";

const dates = weekdays("2020-01-01", 300);
const prices = series(dates, (i) => 100 + Math.sin(i / 7) * 6 + (i % 11) * 0.3);
const table = buildOutcomeTable(prices, DEFAULT_CONFIG);

describe("outcome table", () => {
  it("matches outcome() for every combination checked", () => {
    for (const i of [0, 10, 100, 250, 290, 299]) {
      expect(table.outcomeAt("long", 2, 5, i)).toBe(outcome(prices, i, "long", 2, 5));
      expect(table.outcomeAt("short", 3, 9, i)).toBe(outcome(prices, i, "short", 3, 9));
    }
  });
  it("matches baseRate()", () => {
    expect(table.baseRate("long", 2, 5, 200)).toBeCloseTo(baseRate(prices, "long", 2, 5, 200), 10);
    expect(table.baseRate("short", 1, 3, 120)).toBeCloseTo(baseRate(prices, "short", 1, 3, 120), 10);
  });
  it("indexOf finds a date and returns -1 for an unknown one", () => {
    expect(table.indexOf(dates[42]!)).toBe(42);
    expect(table.indexOf("1999-01-01")).toBe(-1);
  });
});
