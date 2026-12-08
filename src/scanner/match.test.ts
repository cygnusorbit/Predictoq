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
    expect(got.every((g) => Math.abs((g.values[0] ?? Number.NaN) - 50) <= 3)).toBe(true);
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

describe("findSimilar speed-up keeps the same answer", () => {
  it("matches a plain full sort on random data", () => {
    let s = 11;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    const dates = weekdays("2010-01-01", 600);
    const past: FeatureVector[] = dates.map((d) => ({ date: d, values: [rnd(), rnd() * 5, rnd() * 20, rnd() * 100] }));
    const query: FeatureVector = { date: "2030-01-01", values: [0.5, 2, 10, 50] };
    for (const hold of [0, 9]) {
      const got = findSimilar(past, query, cfg, hold).map((v) => v.date);
      expect(got).toEqual(reference(past, query, cfg.similarShare, hold));
    }
  });
});

function reference(past: FeatureVector[], q: FeatureVector, share: number, hold: number): string[] {
  const mu = [0, 1, 2, 3].map((k) => past.reduce((a, p) => a + p.values[k]!, 0) / past.length);
  const sd = [0, 1, 2, 3].map((k) => {
    const v = Math.sqrt(past.reduce((a, p) => a + (p.values[k]! - mu[k]!) ** 2, 0) / past.length);
    return v === 0 ? 1 : v;
  });
  const scored = past.map((p) => ({
    p,
    d: Math.sqrt([0, 1, 2, 3].reduce((a, k) => a + ((p.values[k]! - q.values[k]!) / sd[k]!) ** 2, 0)),
  }));
  scored.sort((a, b) => a.d - b.d || a.p.date.localeCompare(b.p.date));
  const n = Math.max(1, Math.ceil(past.length * share - 1e-9));
  const gap = hold === 0 ? 0 : Math.ceil((hold + 1) * 1.4);
  const kept: FeatureVector[] = [];
  for (const { p } of scored.slice(0, n)) {
    if (kept.every((k) => Math.abs(Date.parse(k.date) - Date.parse(p.date)) / 86_400_000 >= gap)) kept.push(p);
  }
  return kept.map((k) => k.date);
}
