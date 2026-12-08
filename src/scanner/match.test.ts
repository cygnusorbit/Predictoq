import { describe, it, expect } from "vitest";
import { findSimilar } from "@/scanner/match";
import { DEFAULT_CONFIG } from "@/scanner/config";
import { weekdays } from "@/scanner/testdata";
import type { FeatureVector } from "@/scanner/markets";

const cfg = { ...DEFAULT_CONFIG, similarShare: 0.05 };

function vec(date: string, a: number, b = 0): FeatureVector {
  return { date, values: [a, b, 0, 0] };
}

describe("findSimilar", () => {
  it("returns the closest share (5 of 100)", () => {
    const dates = weekdays("2020-01-01", 100);
    const past = dates.map((d, i) => vec(d, i));
    const got = findSimilar(past, vec("2030-01-01", 50), cfg, 0);
    expect(got).toHaveLength(5);
    expect(got.every((g) => Math.abs(g.values[0] - 50) <= 3)).toBe(true);
  });
  it("days closer than the hold limit count once", () => {
    const dates = weekdays("2020-01-01", 100);
    const past = dates.map((d, i) => vec(d, i < 10 ? 0 : 100 + i));
    const got = findSimilar(past, vec("2030-01-01", 0), { ...cfg, similarShare: 0.1 }, 9);
    expect(got).toHaveLength(1);
  });
  it("a dimension with no spread does not break matching", () => {
    const dates = weekdays("2020-01-01", 40);
    const past = dates.map((d, i) => vec(d, i, 7));
    const got = findSimilar(past, vec("2030-01-01", 10, 7), cfg, 0);
    expect(got.length).toBeGreaterThan(0);
    expect(got.every((g) => Number.isFinite(g.values[0]))).toBe(true);
  });
  it("empty past returns empty", () => {
    expect(findSimilar([], vec("2030-01-01", 1), cfg, 5)).toEqual([]);
  });
});
