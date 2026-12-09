import { describe, expect, it } from "vitest";
import { generateTotoSets, MIN_HISTORY_DRAWS, numberStats, seededRandom, upcomingTotoDates } from "@/lib/lottery/picks";

function fakeHistory(draws: number): number[][] {
  const rand = seededRandom("history");
  return Array.from({ length: draws }, () => {
    const set = new Set<number>();
    while (set.size < 6) set.add(1 + Math.floor(rand() * 49));
    return [...set].sort((a, b) => a - b);
  });
}

describe("numberStats", () => {
  it("counts draws, gaps and repeats", () => {
    const h = [[1, 2, 3, 4, 5, 6], [1, 7, 8, 9, 10, 11], [12, 13, 14, 15, 16, 17]];
    const s = numberStats(h);
    const one = s.find((x) => x.n === 1)!;
    expect(one.count).toBe(2);
    expect(one.gap).toBe(1);
    expect(one.repeats).toBe(1);
    expect(one.repeatChances).toBe(2);
    expect(s.find((x) => x.n === 12)!.gap).toBe(0);
    expect(s.find((x) => x.n === 49)!.count).toBe(0);
  });
});

describe("generateTotoSets", () => {
  const history = fakeHistory(300);
  it("makes valid, distinct sets of six", () => {
    const sets = generateTotoSets(history, { sets: 3, seed: "toto-2026-12-14" });
    expect(sets).toHaveLength(3);
    for (const s of sets) {
      expect(s.numbers).toHaveLength(6);
      expect(new Set(s.numbers).size).toBe(6);
      expect(s.numbers.every((n) => /^\d\d$/.test(n) && Number(n) >= 1 && Number(n) <= 49)).toBe(true);
      expect([...s.numbers].sort()).toEqual(s.numbers);
      expect(s.reason.startsWith("Data only.")).toBe(true);
    }
    expect(new Set(sets.map((s) => s.numbers.join(" "))).size).toBe(3);
  });
  it("gives the same lists for the same seed and different ones for another", () => {
    const a = generateTotoSets(history, { sets: 2, seed: "x" });
    const b = generateTotoSets(history, { sets: 2, seed: "x" });
    const c = generateTotoSets(history, { sets: 2, seed: "y" });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });
  it("refuses a short history", () => {
    expect(() => generateTotoSets(fakeHistory(MIN_HISTORY_DRAWS - 1), { sets: 1, seed: "s" })).toThrow();
  });
});

describe("upcomingTotoDates", () => {
  it("finds the next Monday and Thursday", () => {
    // Wed 2026-12-09 13:00 Singapore time
    const now = new Date("2026-12-09T05:00:00Z");
    expect(upcomingTotoDates(now, 3)).toEqual(["2026-12-10", "2026-12-14", "2026-12-17"]);
  });
  it("includes today only before noon Singapore time", () => {
    expect(upcomingTotoDates(new Date("2026-12-10T02:00:00Z"), 1)).toEqual(["2026-12-10"]); // 10:00 SG, Thursday
    expect(upcomingTotoDates(new Date("2026-12-10T05:00:00Z"), 1)).toEqual(["2026-12-14"]); // 13:00 SG
  });
});
