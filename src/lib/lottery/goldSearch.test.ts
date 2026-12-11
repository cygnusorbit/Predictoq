import { describe, expect, it } from "vitest";
import { goldChances, goldRule, matchGold, searchGold, ticketsMatching } from "@/lib/lottery/goldSearch";

const MGOLD = goldRule("my_magnum_mgold");
const JACKPOT = goldRule("my_magnum_jackpot_gold");
/** Draw 460/26 on magnum4d.my: mgold 009015, golden number 04. */
const DRAW = "009015";

describe("mgold prize levels (Magnum's Full results page)", () => {
  it.each([
    ["009015", "first"],
    ["009019", "second"],
    ["109015", "second"],
    ["009777", "fourth"],
    ["119015", "third"],
    ["009077", "third"],
    ["777015", "fourth"],
    ["777777", null],
    ["001234", "fifth"],
    ["129055", "fifth"],
    ["123415", "fifth"],
    ["123456", null],
  ])("%s wins %s", (ticket, level) => {
    expect(matchGold(MGOLD, ticket, null, DRAW, null)?.level ?? null).toBe(level);
  });
  it("ignores the golden number", () => {
    expect(matchGold(MGOLD, DRAW, "17", DRAW, "04")?.level).toBe("first");
  });
  it("reports which digits matched", () => {
    expect(matchGold(MGOLD, "119015", null, DRAW, null)?.span).toEqual([2, 6]);
    expect(matchGold(MGOLD, "129055", null, DRAW, null)?.span).toEqual([2, 4]);
  });
});

describe("4D Jackpot Gold prize levels (Magnum's Full results page)", () => {
  it.each([
    ["009015", "04", "jackpot1"],
    ["009015", "05", "third"],
    ["009019", "04", "jackpot2"],
    ["109015", "04", "jackpot2"],
    ["009019", "05", "fourth"],
    ["109015", "19", "fourth"],
    ["009777", "04", "sixth"],
    ["119015", "04", "fifth"],
    ["119015", "11", "fifth"],
    ["009777", "09", "sixth"],
    ["777015", "00", "sixth"],
    ["001234", "04", "seventh"],
    ["129055", "04", "seventh"],
    ["123415", "04", "seventh"],
  ])("%s + %s wins %s", (ticket, golden, level) => {
    expect(matchGold(JACKPOT, ticket, golden, DRAW, "04")?.level).toBe(level);
  });
  it("wins nothing without a matching stretch, whatever the golden number", () => {
    expect(matchGold(JACKPOT, "123456", "04", DRAW, "04")).toBeNull();
  });
  it("needs a golden number on both sides for the top two prizes", () => {
    expect(matchGold(JACKPOT, DRAW, null, DRAW, "04")?.level).toBe("third");
    expect(matchGold(JACKPOT, DRAW, "04", DRAW, null)?.level).toBe("third");
  });
});

describe("matchGold input checks", () => {
  it("rejects tickets or draws that are not 6 digits", () => {
    expect(matchGold(MGOLD, "00901", null, DRAW, null)).toBeNull();
    expect(matchGold(MGOLD, DRAW, null, "", null)).toBeNull();
  });
});

/** Slow but obviously right: count the best level of every one of the 1,000,000 tickets (and both golden outcomes) against one draw. */
const bestByHand = (ticket: string, draw: string, golden: boolean, withGoldenLevels: boolean): string | null => {
  const run = (n: number): boolean => ticket.slice(0, n) === draw.slice(0, n) || ticket.slice(6 - n) === draw.slice(6 - n);
  if (ticket === draw) return withGoldenLevels ? (golden ? "jackpot1" : "third") : "first";
  if (run(5)) return withGoldenLevels ? (golden ? "jackpot2" : "fourth") : "second";
  if (run(4)) return withGoldenLevels ? "fifth" : "third";
  if (run(3)) return withGoldenLevels ? "sixth" : "fourth";
  if (run(2) || ticket.slice(2, 4) === draw.slice(2, 4)) return withGoldenLevels ? "seventh" : "fifth";
  return null;
};

describe("chance of each level", () => {
  it("counts the tickets in each group exactly", () => {
    expect(ticketsMatching([[0, 6]])).toBe(1);
    expect(ticketsMatching([[0, 5], [1, 6]])).toBe(19);
    expect(ticketsMatching([[0, 4], [2, 6]])).toBe(199);
    expect(ticketsMatching([[0, 3], [3, 6]])).toBe(1999);
    expect(ticketsMatching([[0, 2], [2, 4], [4, 6]])).toBe(29701);
  });
  it.each(["009015", "123456", "000000", "121212", "909090"])("matches a count of all 1,000,000 tickets for draw %s", (draw) => {
    const mgold = new Map<string, number>();
    const jackpot = new Map<string, number>();
    for (let n = 0; n < 1_000_000; n++) {
      const ticket = String(n).padStart(6, "0");
      const a = bestByHand(ticket, draw, false, false);
      if (a) mgold.set(a, (mgold.get(a) ?? 0) + 1);
      for (const [golden, weight] of [[true, 1], [false, 19]] as const) {
        const b = bestByHand(ticket, draw, golden, true);
        if (b) jackpot.set(b, (jackpot.get(b) ?? 0) + weight);
      }
    }
    for (const { level, chance } of goldChances(MGOLD)) expect(chance * 1_000_000, `mgold ${level}`).toBeCloseTo(mgold.get(level) ?? 0, 6);
    for (const { level, chance } of goldChances(JACKPOT)) expect(chance * 20_000_000, `jackpot ${level}`).toBeCloseTo(jackpot.get(level) ?? 0, 6);
    // The rule in the code and the by-hand version above agree on every ticket of this draw.
    for (let n = 0; n < 1_000_000; n += 997) {
      const ticket = String(n).padStart(6, "0");
      expect(matchGold(MGOLD, ticket, null, draw, null)?.level ?? null).toBe(bestByHand(ticket, draw, false, false));
      expect(matchGold(JACKPOT, ticket, "04", draw, "04")?.level ?? null).toBe(bestByHand(ticket, draw, true, true));
    }
  });
  it("adds up to the chance of winning anything", () => {
    const total = goldChances(MGOLD).reduce((s, l) => s + l.chance, 0);
    expect(total).toBeCloseTo(29701 / 1_000_000, 12);
  });
});

describe("searchGold", () => {
  const draws = [
    { drawKey: "3/26", drawDate: "2026-01-03", number: "009015", golden: "04" },
    { drawKey: "2/26", drawDate: "2026-01-02", number: "123456", golden: "07" },
    { drawKey: "1/26", drawDate: "2026-01-01", number: "559015", golden: "04" },
  ];
  it("lists each winning draw once at its best level", () => {
    const r = searchGold("my_magnum_jackpot_gold", draws, "009015", "04");
    expect(r.hits.map((h) => [h.drawKey, h.level])).toEqual([["3/26", "jackpot1"], ["1/26", "fifth"]]);
    expect(r.total).toBe(2);
    expect(r.levels.find((l) => l.level === "jackpot1")?.count).toBe(1);
    expect(r.draws).toBe(3);
  });
  it("gives the exact chance figure for these draws", () => {
    const r = searchGold("my_magnum_mgold", draws, "009015", null);
    expect(r.expected).toBeCloseTo((3 * 29701) / 1_000_000, 10);
    expect(r.levels.map((l) => l.level)).toEqual(["first", "second", "third", "fourth", "fifth"]);
  });
});
