import { describe, it, expect } from "vitest";
import { wilsonLower, mean, stdev, percentileRank } from "@/scanner/stats";

describe("stats", () => {
  it("3 of 3 is below 0.5", () => {
    expect(wilsonLower(3, 3)).toBeLessThan(0.5);
  });
  it("44 of 48 is about 0.80", () => {
    expect(Math.abs(wilsonLower(44, 48) - 0.8045)).toBeLessThan(0.01);
  });
  it("47 of 48 is about 0.89", () => {
    expect(Math.abs(wilsonLower(47, 48) - 0.891)).toBeLessThan(0.01);
  });
  it("0 of 0 is 0", () => {
    expect(wilsonLower(0, 0)).toBe(0);
  });
  it("mean and stdev are correct", () => {
    expect(mean([2, 4, 6])).toBe(4);
    expect(stdev([2, 4, 6])).toBeCloseTo(1.632993, 5);
    expect(stdev([5])).toBe(0);
  });
  it("percentileRank of the max is 100 and of the min is small", () => {
    expect(percentileRank([1, 2, 3, 4], 4)).toBe(100);
    expect(percentileRank([1, 2, 3, 4], 1)).toBe(25);
  });
});
