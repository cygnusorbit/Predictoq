import { describe, it, expect } from "vitest";
import { seasonalBenchmark } from "@/scanner/seasonal";
import { DEFAULT_CONFIG } from "@/scanner/config";
import { series, weekdays } from "@/scanner/testdata";
import type { Point } from "@/scanner/types";

const dates = weekdays("2021-01-04", 1500);

function withBump(level: number): Point[] {
  const prices = series(dates, () => 100);
  for (let y = 1; y <= 5; y++) {
    const target = `${2026 - y}-03-02`;
    let idx = -1;
    for (let i = 0; i < dates.length; i++) if (dates[i]! <= target) idx = i;
    prices[idx + 2] = { ...prices[idx + 2]!, value: level };
  }
  return prices;
}

describe("seasonalBenchmark", () => {
  it("counts one case per earlier year and ignores years without data", () => {
    const res = seasonalBenchmark(withBump(105), ["2026-03-02"], DEFAULT_CONFIG, "long", 3, 5);
    expect(res.cases).toBe(5);
    expect(res.hits).toBe(5);
    expect(res.accuracy).toBe(1);
  });
  it("short mirrors long", () => {
    const res = seasonalBenchmark(withBump(95), ["2026-03-02"], DEFAULT_CONFIG, "short", 3, 5);
    expect(res.hits).toBe(5);
    const wrong = seasonalBenchmark(withBump(95), ["2026-03-02"], DEFAULT_CONFIG, "long", 3, 5);
    expect(wrong.hits).toBe(0);
  });
  it("no test days gives zero cases and accuracy 0", () => {
    expect(seasonalBenchmark(withBump(105), [], DEFAULT_CONFIG, "long", 3, 5)).toEqual({ cases: 0, hits: 0, accuracy: 0 });
  });
});
