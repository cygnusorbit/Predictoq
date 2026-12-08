import { describe, it, expect } from "vitest";
import { makeClaim } from "@/scanner/claim";
import { buildOutcomeTable } from "@/scanner/table";
import { DEFAULT_CONFIG } from "@/scanner/config";
import { series, weekdays } from "@/scanner/testdata";
import type { FeatureVector } from "@/scanner/markets";

const cfg = DEFAULT_CONFIG;
const dates = weekdays("2020-01-01", 1200);
const decision = 1150;

function spiked(spikes: number[], level: number) {
  return series(dates, (i) => (spikes.some((s) => s + 2 === i) ? level : 100));
}
function vectors(idx: number[]): FeatureVector[] {
  return idx.map((s) => ({ date: dates[s]!, values: [0, 0, 0, 0] }));
}
function byHold(list: FeatureVector[]): Record<number, FeatureVector[]> {
  return Object.fromEntries(cfg.holds.map((h) => [h, list]));
}
const spikeDays = (n: number) => Array.from({ length: n }, (_, k) => 50 + 25 * k);

describe("makeClaim", () => {
  it("a clear long pattern gives a claim with correct hits and cases", () => {
    const prices = spiked(spikeDays(40), 104);
    const claim = makeClaim(buildOutcomeTable(prices, cfg), byHold(vectors(spikeDays(40))), decision, cfg);
    expect(claim).not.toBeNull();
    expect(claim!.dir).toBe("long");
    expect(claim!.cases).toBe(40);
    expect(claim!.hits).toBe(40);
    expect(claim!.accuracy).toBe(1);
    expect(claim!.baseRate).toBeLessThan(0.5);
    expect(claim!.lowerBound).toBeGreaterThan(0.9);
  });
  it("short and long are scored separately", () => {
    const prices = spiked(spikeDays(40), 96);
    const claim = makeClaim(buildOutcomeTable(prices, cfg), byHold(vectors(spikeDays(40))), decision, cfg);
    expect(claim!.dir).toBe("short");
  });
  it("no claim under 30 cases", () => {
    const prices = spiked(spikeDays(20), 104);
    expect(makeClaim(buildOutcomeTable(prices, cfg), byHold(vectors(spikeDays(20))), decision, cfg)).toBeNull();
  });
  it("an easy target that only equals the base rate gives no claim", () => {
    const prices = series(dates, (i) => 100 * Math.pow(1.005, i));
    expect(makeClaim(buildOutcomeTable(prices, cfg), byHold(vectors(spikeDays(40))), decision, cfg)).toBeNull();
  });
  it("outcomes not yet known on the decision day are not counted", () => {
    const prices = spiked(spikeDays(35), 104);
    const late = [1146, 1147, 1148, 1149, 1150, 1148, 1149, 1147, 1146, 1145];
    const claim = makeClaim(buildOutcomeTable(prices, cfg), byHold(vectors([...spikeDays(35), ...late])), decision, cfg);
    expect(claim!.cases).toBe(35);
  });
});

describe("makeClaim with split selection", () => {
  const one = { ...cfg, targets: [3], holds: [3] };
  const split = { ...one, selection: "split" as const };
  const days80 = Array.from({ length: 80 }, (_, k) => 50 + 12 * k);
  // older 40 days all rise 4 percent, newer 40 days only every other one does
  const bumped = days80.filter((_, k) => k < 40 || k % 2 === 0);

  it("same mode reports the accuracy over all similar days", () => {
    const prices = spiked(bumped, 104);
    const claim = makeClaim(buildOutcomeTable(prices, one), { 3: vectors(days80) }, decision, one);
    expect(claim!.cases).toBe(80);
    expect(claim!.accuracy).toBeCloseTo(60 / 80, 6);
  });
  it("split mode picks on the older half and reports the newer half's accuracy", () => {
    const prices = spiked(bumped, 104);
    const claim = makeClaim(buildOutcomeTable(prices, split), { 3: vectors(days80) }, decision, split);
    expect(claim).not.toBeNull();
    expect(claim!.cases).toBe(40);
    expect(claim!.accuracy).toBeCloseTo(0.5, 6);
  });
  it("split mode needs enough cases in the newer half", () => {
    const prices = spiked(spikeDays(40), 104);
    expect(makeClaim(buildOutcomeTable(prices, one), { 3: vectors(spikeDays(40)) }, decision, one)).not.toBeNull();
    expect(makeClaim(buildOutcomeTable(prices, split), { 3: vectors(spikeDays(40)) }, decision, split)).toBeNull();
  });
});
