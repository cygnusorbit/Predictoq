import { describe, it, expect } from "vitest";
import { pctChange, seasonalDeviation, positioningPercentile } from "@/scanner/features";
import type { Point } from "@/scanner/types";

const p = (date: string, value: number): Point => ({ date, value });

describe("features", () => {
  it("pctChange 5 days on a known series", () => {
    const prices = [100, 101, 102, 103, 104, 110].map((v, i) => p(`2026-01-0${i + 1}`, v));
    expect(pctChange(prices, 5, 5)).toBeCloseTo(10, 6);
    expect(pctChange(prices, 3, 5)).toBeNull();
  });
  it("seasonalDeviation of a value equal to the same-week average is 0", () => {
    const w = [p("2022-03-11", 100), p("2023-03-10", 100), p("2024-03-08", 100), p("2025-03-07", 100), p("2026-03-06", 100)];
    expect(seasonalDeviation(w, "2026-03-10", 5)).toBeCloseTo(0, 6);
  });
  it("seasonalDeviation is +10 when the latest is 10 percent above the average", () => {
    const w = [p("2023-03-10", 100), p("2024-03-08", 100), p("2025-03-07", 100), p("2026-03-06", 110)];
    expect(seasonalDeviation(w, "2026-03-10", 5)).toBeCloseTo(10, 6);
  });
  it("seasonalDeviation is null with 2 prior years", () => {
    const w = [p("2025-03-07", 100), p("2024-03-08", 100), p("2026-03-06", 110)];
    expect(seasonalDeviation(w, "2026-03-10", 5)).toBeNull();
  });
  it("seasonalDeviation ignores values after the decision date", () => {
    const base = [p("2023-03-10", 100), p("2024-03-08", 100), p("2025-03-07", 100), p("2026-03-06", 110)];
    const withFuture = [...base, p("2026-03-13", 500)];
    expect(seasonalDeviation(withFuture, "2026-03-10", 5)).toBeCloseTo(10, 6);
  });
  it("positioningPercentile of the highest value in range is 100", () => {
    const w: Point[] = [];
    for (let i = 0; i < 80; i++) w.push(p(addWeeks("2025-01-03", i), i));
    const last = w[w.length - 1]!;
    expect(positioningPercentile(w, last.date, 3)).toBe(100);
  });
  it("positioningPercentile is null with under 1 year of history", () => {
    const w = [p("2026-01-02", 1), p("2026-02-06", 2), p("2026-03-06", 3)];
    expect(positioningPercentile(w, "2026-03-10", 3)).toBeNull();
  });
  it("all three return null on empty input", () => {
    expect(pctChange([], 0, 5)).toBeNull();
    expect(seasonalDeviation([], "2026-03-10", 5)).toBeNull();
    expect(positioningPercentile([], "2026-03-10", 3)).toBeNull();
  });
});

function addWeeks(date: string, weeks: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + weeks * 7);
  return d.toISOString().slice(0, 10);
}
