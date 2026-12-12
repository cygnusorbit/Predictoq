import { describe, expect, it } from "vitest";
import {
  BOT_STRATEGIES, botPicks, callChance, callHolds, callPoints, cleanLeagueName, cutoffInstant, earnedBadges, expectedPointsPerNumber, longestRun,
  openDrawDates, parseCalledNumbers, parseCutoff, parseDigitCalls, scoreDigitCalls, scoreNumbers, weekStartOf, anyPrizeOneIn, encodeDigitCall,
} from "@/lib/lottery/predict";

/** A fixed random source that counts 0,1,2,... so tests are repeatable. */
const counter = (): ((max: number) => number) => {
  let i = 0;
  return (max) => (i++ * 7919) % max;
};

describe("draw calendar", () => {
  it("lists the open Wed, Sat and Sun draws before the cut-off, Singapore time", () => {
    // Saturday 12 Dec 2026, 15:00 in Singapore (07:00 UTC): today is still open.
    expect(openDrawDates(new Date("2026-12-12T07:00:00Z"), 3, "18:00")).toEqual(["2026-12-12", "2026-12-13", "2026-12-16"]);
  });
  it("skips today once the cut-off has passed", () => {
    expect(openDrawDates(new Date("2026-12-12T10:00:01Z"), 2, "18:00")).toEqual(["2026-12-13", "2026-12-16"]);
    expect(openDrawDates(new Date("2026-12-12T09:59:59Z"), 1, "18:00")).toEqual(["2026-12-12"]);
  });
  it("uses the Singapore day, not the UTC day", () => {
    // 17:30 UTC on Tuesday is 01:30 Wednesday in Singapore: Wednesday is open.
    expect(openDrawDates(new Date("2026-12-15T17:30:00Z"), 1, "18:00")).toEqual(["2026-12-16"]);
  });
  it("falls back to 18:00 for a bad cut-off setting", () => {
    expect(parseCutoff("25:99")).toEqual({ hour: 18, minute: 0 });
    expect(parseCutoff(undefined)).toEqual({ hour: 18, minute: 0 });
    expect(parseCutoff("17:45")).toEqual({ hour: 17, minute: 45 });
    expect(cutoffInstant("2026-12-12", "18:00").toISOString()).toBe("2026-12-12T10:00:00.000Z");
  });
});

describe("scoring numbers", () => {
  const tiers = { first: ["1234"], second: ["5678"], third: ["0001"], starter: ["1111", "2222"], consolation: ["3333", "1234"] };
  it("adds the points of every prize a number wins", () => {
    const s = scoreNumbers(["1234", "9999", "2222", "5678", "0000"], tiers);
    expect(s.hits).toEqual([{ number: "1234", tier: "first" }, { number: "1234", tier: "consolation" }, { number: "2222", tier: "starter" }, { number: "5678", tier: "second" }]);
    expect(s.points).toBe(100 + 5 + 10 + 50);
  });
  it("scores nothing for numbers that were not drawn", () => {
    expect(scoreNumbers(["0000", "9999"], tiers)).toEqual({ points: 0, hits: [] });
  });
  it("accepts exactly five different 4-digit numbers", () => {
    expect(parseCalledNumbers(["1234", "0001", "9999", "5678", "0000"])).toHaveLength(5);
    expect(parseCalledNumbers(["1234", "1234", "9999", "5678", "0000"])).toBeNull();
    expect(parseCalledNumbers(["1234", "0001", "9999", "5678"])).toBeNull();
    expect(parseCalledNumbers(["1234", "0001", "9999", "5678", "123"])).toBeNull();
    expect(parseCalledNumbers("12345")).toBeNull();
  });
  it("states the luck baseline from the real prize count", () => {
    expect(expectedPointsPerNumber()).toBeCloseTo(0.0325, 6);
    expect(anyPrizeOneIn(1)).toBe(435);
    expect(anyPrizeOneIn(5)).toBe(87);
  });
});

describe("digit forecast", () => {
  it("reads and rejects calls", () => {
    expect(parseDigitCalls(["parity:odd", "exact:2:7"])).toHaveLength(2);
    expect(parseDigitCalls(["parity:odd", "parity:even"])).toBeNull();
    expect(parseDigitCalls(["exact:5:1"])).toBeNull();
    expect(parseDigitCalls(["exact:1:10"])).toBeNull();
    expect(parseDigitCalls([])).toBeNull();
    expect(parseDigitCalls(["size:huge"])).toBeNull();
  });
  it("judges each kind of call against the first prize", () => {
    expect(callHolds({ kind: "parity", pick: "odd" }, "1237")).toBe(true);
    expect(callHolds({ kind: "parity", pick: "even" }, "1237")).toBe(false);
    expect(callHolds({ kind: "size", pick: "big" }, "9990")).toBe(true); // sum 27
    expect(callHolds({ kind: "size", pick: "big" }, "9900")).toBe(true); // sum 18
    expect(callHolds({ kind: "size", pick: "small" }, "9800")).toBe(true); // sum 17
    expect(callHolds({ kind: "lead", pick: "high" }, "5000")).toBe(true);
    expect(callHolds({ kind: "lead", pick: "low" }, "4999")).toBe(true);
    expect(callHolds({ kind: "exact", pos: 3, digit: 7 }, "1273")).toBe(true);
    expect(callHolds({ kind: "exact", pos: 3, digit: 7 }, "1237")).toBe(false);
  });
  it("prices points from the exact odds, so a call is worth about one point on average", () => {
    expect(callPoints({ kind: "parity", pick: "odd" })).toBe(2);
    expect(callPoints({ kind: "exact", pos: 1, digit: 4 })).toBe(10);
    for (const c of [{ kind: "size", pick: "big" }, { kind: "size", pick: "small" }, { kind: "lead", pick: "low" }] as const) {
      expect(callChance(c) * callPoints(c)).toBeGreaterThan(0.9);
      expect(callChance(c) * callPoints(c)).toBeLessThan(1.1);
    }
  });
  it("scores a set of calls", () => {
    const calls = parseDigitCalls(["parity:odd", "size:small", "exact:1:1"])!;
    const s = scoreDigitCalls(calls, "1237");
    expect(s.results.map((r) => [r.call, r.right])).toEqual([["parity:odd", true], ["size:small", true], ["exact:1:1", true]]);
    expect(s.points).toBe(2 + 2 + 10);
    expect(encodeDigitCall(calls[2]!)).toBe("exact:1:1");
  });
});

describe("bots", () => {
  const history = [
    ["1000", "2000", "3000", "4000"],
    ["1000", "2000", "5000", "6000"],
    ["1000", "7000", "8000", "9000"],
  ];
  it("gives five different 4-digit numbers for every strategy, even with no history", () => {
    for (const s of BOT_STRATEGIES) {
      for (const h of [history, []]) {
        const picks = botPicks(s, h, 5, counter(), "2512");
        expect(picks).toHaveLength(5);
        expect(new Set(picks).size).toBe(5);
        expect(picks.every((p) => /^\d{4}$/.test(p))).toBe(true);
      }
    }
  });
  it("most_drawn puts the most repeated numbers first", () => {
    expect(botPicks("most_drawn", history, 2, counter()).slice(0, 2)).toEqual(["1000", "2000"]);
  });
  it("longest_gap puts the number seen longest ago first", () => {
    expect(["7000", "8000", "9000"]).toContain(botPicks("longest_gap", history, 1, counter())[0]);
  });
  it("least_drawn never picks a number that is in the history", () => {
    const seen = new Set(history.flat());
    expect(botPicks("least_drawn", history, 5, counter()).every((p) => !seen.has(p))).toBe(true);
  });
  it("repeat_last and mirror use the newest draw", () => {
    expect(botPicks("repeat_last", history, 3, counter())).toEqual(["1000", "2000", "3000"]);
    expect(botPicks("mirror", [["1234", "5678"]], 2, counter())).toEqual(["4321", "8765"]);
  });
  it("birthday gives DDMM and MMDD first", () => {
    expect(botPicks("birthday", history, 3, counter(), "2512").slice(0, 2)).toEqual(["2512", "1225"]);
  });
});

describe("league and badges", () => {
  it("finds the Monday of a week", () => {
    expect(weekStartOf("2026-12-13")).toBe("2026-12-07");
    expect(weekStartOf("2026-12-07")).toBe("2026-12-07");
    expect(weekStartOf("2026-12-16")).toBe("2026-12-14");
  });
  it("cleans league names", () => {
    expect(cleanLeagueName("  Lucky   Fox ")).toBe("Lucky Fox");
    expect(cleanLeagueName("a")).toBeNull();
    expect(cleanLeagueName("x".repeat(31))).toBeNull();
    expect(cleanLeagueName("me@mail.com")).toBeNull();
    expect(cleanLeagueName("see www.site.com")).toBeNull();
  });
  it("counts runs in date order", () => {
    const items = [{ date: "2026-01-03", ok: true }, { date: "2026-01-01", ok: true }, { date: "2026-01-02", ok: false }, { date: "2026-01-04", ok: true }];
    expect(longestRun(items, (x) => x.ok)).toBe(2);
  });
  it("awards badges by plain rules", () => {
    const none = earnedBadges({ next: [], digits: [] });
    expect(none).toEqual([]);
    const next = ["01", "02", "03"].map((d) => ({ date: `2026-01-${d}`, points: 10, hits: 1, randomPoints: 0 }));
    const digits = ["01", "02", "03", "04", "05", "07"].map((d) => ({ date: `2026-02-${d}`, right: 1, total: 3 }));
    const b = earnedBadges({ next, digits: [...digits, { date: "2026-02-06", right: 3, total: 3 }] });
    expect(b).toEqual(["first_call", "ten_calls", "first_hit", "beat_random_3", "digit_streak_5", "clean_sweep"]);
  });
  it("a tie with the Random Bot does not beat it", () => {
    const next = ["01", "02", "03"].map((d) => ({ date: `2026-01-${d}`, points: 0, hits: 0, randomPoints: 0 }));
    expect(earnedBadges({ next, digits: [] })).toEqual(["first_call"]);
  });
});
