import { describe, expect, it } from "vitest";
import { GAME_TABS, birthdayNumbers, cardFromTiers, gameTabFrom, parseNumberList, playViewFrom, randomCard, replaySummary, spotChancePct, spotRound, type FourDCard } from "@/lib/lottery/play";

/** Steps through 0..max-1 without repeats for the first 10,000 calls (7919 and 10000 share no factor). */
const stepper = () => {
  let i = 0;
  return (max: number): number => (i++ * 7919) % max;
};

const real: FourDCard = {
  first: "1234",
  second: "5678",
  third: "0001",
  starter: Array.from({ length: 10 }, (_, i) => String(1000 + i)),
  consolation: Array.from({ length: 10 }, (_, i) => String(2000 + i)),
};
const all = (c: FourDCard): string[] => [c.first, c.second, c.third, ...c.starter, ...c.consolation];

describe("birthdayNumbers", () => {
  it("gives day-month and month-day", () => {
    expect(birthdayNumbers(25, 12)).toEqual(["2512", "1225"]);
    expect(birthdayNumbers(5, 3)).toEqual(["0503", "0305"]);
  });
  it("gives one number when both orders are the same", () => {
    expect(birthdayNumbers(11, 11)).toEqual(["1111"]);
  });
  it("accepts 29 February", () => {
    expect(birthdayNumbers(29, 2)).toEqual(["2902", "0229"]);
  });
  it("refuses days that do not exist", () => {
    expect(birthdayNumbers(31, 4)).toBeNull();
    expect(birthdayNumbers(30, 2)).toBeNull();
    expect(birthdayNumbers(0, 1)).toBeNull();
    expect(birthdayNumbers(1, 13)).toBeNull();
    expect(birthdayNumbers(1.5, 1)).toBeNull();
  });
});

describe("parseNumberList", () => {
  it("keeps unique numbers in the order given", () => {
    expect(parseNumberList(" 1234, 5678,1234 ", 20)).toEqual({ ok: true, numbers: ["1234", "5678"] });
  });
  it("reports an empty list", () => {
    expect(parseNumberList(" , ", 20)).toEqual({ ok: false, error: "empty" });
  });
  it("reports a bad number", () => {
    expect(parseNumberList("1234,12a4", 20)).toEqual({ ok: false, error: "bad-number" });
    expect(parseNumberList("123", 20)).toEqual({ ok: false, error: "bad-number" });
  });
  it("reports a list over the limit", () => {
    expect(parseNumberList("1111,2222,3333", 2)).toEqual({ ok: false, error: "too-many" });
  });
});

describe("replaySummary", () => {
  const hits = [
    { drawKey: "5000", drawDate: "2026-12-10", tier: "starter", value: "1234" },
    { drawKey: "4000", drawDate: "2020-01-01", tier: "first", value: "1234" },
    { drawKey: "3000", drawDate: "2010-01-01", tier: "consolation", value: "9999" },
  ];
  const out = replaySummary(["1234", "9999", "0000"], { draws: 100, prizes: 2300, hits });
  it("counts each number per tier, newest draw first", () => {
    expect(out.rows[0]).toEqual({
      number: "1234",
      total: 2,
      tiers: [
        { tier: "first", count: 1 },
        { tier: "second", count: 0 },
        { tier: "third", count: 0 },
        { tier: "starter", count: 1 },
        { tier: "consolation", count: 0 },
      ],
      lastKey: "5000",
      lastDate: "2026-12-10",
    });
    expect(out.rows[1]?.total).toBe(1);
  });
  it("keeps numbers that never came up", () => {
    expect(out.rows[2]).toMatchObject({ number: "0000", total: 0, lastKey: null, lastDate: null });
  });
  it("gives the chance expectation per number", () => {
    expect(out.expected).toBeCloseTo(0.23);
    expect(out.draws).toBe(100);
  });
});

describe("cardFromTiers", () => {
  it("builds a card from a stored draw", () => {
    const card = cardFromTiers([
      { tier: "first", values: ["1234"] },
      { tier: "second", values: ["5678"] },
      { tier: "third", values: ["0001"] },
      { tier: "starter", values: ["1000", "1001"] },
      { tier: "consolation", values: ["2000"] },
    ]);
    expect(card).toEqual({ first: "1234", second: "5678", third: "0001", starter: ["1000", "1001"], consolation: ["2000"] });
  });
  it("reads Magnum's special group", () => {
    const card = cardFromTiers([
      { tier: "first", values: ["1"] },
      { tier: "second", values: ["2"] },
      { tier: "third", values: ["3"] },
      { tier: "special", values: ["4"] },
    ], "special");
    expect(card?.starter).toEqual(["4"]);
    expect(card?.consolation).toEqual([]);
  });
  it("refuses a draw missing a top prize", () => {
    expect(cardFromTiers([{ tier: "first", values: ["1234"] }, { tier: "second", values: ["5678"] }])).toBeNull();
  });
});

describe("randomCard", () => {
  it("copies the shape of the real card", () => {
    const short: FourDCard = { ...real, starter: real.starter.slice(0, 4), consolation: [] };
    const card = randomCard(short, stepper());
    expect(card.starter).toHaveLength(4);
    expect(card.consolation).toHaveLength(0);
  });
  it("gives 4-digit numbers with no repeats and none from the avoid list", () => {
    const card = randomCard(real, stepper(), all(real));
    const values = all(card);
    expect(values.every((v) => /^\d{4}$/.test(v))).toBe(true);
    expect(new Set(values).size).toBe(values.length);
    expect(values.some((v) => all(real).includes(v))).toBe(false);
  });
  it("fails loudly when the random source is stuck", () => {
    expect(() => randomCard(real, () => 0)).toThrow(/kept repeating/);
  });
});

describe("spotRound", () => {
  it("puts the real card where the random answer says", () => {
    const round = spotRound(real, stepper());
    expect(round.cards).toHaveLength(4);
    expect(round.answer).toBeGreaterThanOrEqual(0);
    expect(round.answer).toBeLessThan(4);
    expect(round.cards[round.answer]).toEqual(real);
  });
  it("never repeats a number across the cards", () => {
    const round = spotRound(real, stepper());
    const values = round.cards.flatMap(all);
    expect(new Set(values).size).toBe(values.length);
  });
  it("gives the chance baseline", () => {
    expect(spotChancePct()).toBe(25);
    expect(spotChancePct(4)).toBe(20);
  });
});

describe("gameTabFrom", () => {
  it("keeps a known tab", () => {
    for (const tab of GAME_TABS) expect(gameTabFrom(tab)).toBe(tab);
  });
  it("opens the first tab for a missing or unknown name", () => {
    expect(gameTabFrom(undefined)).toBe("replay");
    expect(gameTabFrom("SPOT")).toBe("replay");
    expect(gameTabFrom("<script>")).toBe("replay");
  });
});

describe("playViewFrom", () => {
  it("opens Play by default and for unknown names", () => {
    expect(playViewFrom(undefined)).toEqual({ top: "play", practice: "replay" });
    expect(playViewFrom("nonsense", "nonsense")).toEqual({ top: "play", practice: "replay" });
    expect(playViewFrom("constructor").top).toBe("play");
  });
  it("opens each tab", () => {
    for (const x of ["play", "scoreboard", "results", "practice"] as const) expect(playViewFrom(x).top).toBe(x);
  });
  it("sends the old 0.0.42 tab links to the new tabs", () => {
    expect(playViewFrom("next").top).toBe("play");
    expect(playViewFrom("digit").top).toBe("play");
    expect(playViewFrom("bots").top).toBe("scoreboard");
    expect(playViewFrom("league").top).toBe("scoreboard");
    expect(playViewFrom("calls").top).toBe("results");
  });
  it("opens a practice game from p, and from an old ?g=spot link", () => {
    expect(playViewFrom("practice", "spot")).toEqual({ top: "practice", practice: "spot" });
    expect(playViewFrom("practice")).toEqual({ top: "practice", practice: "replay" });
    expect(playViewFrom("birthday")).toEqual({ top: "practice", practice: "birthday" });
  });
});
