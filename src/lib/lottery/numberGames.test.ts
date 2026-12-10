import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import th from "../../../messages/th.json";
import { ALL_GAMES, NUMBER_GAMES, numberGame } from "@/lib/lottery/countries";
import { frequencyCells, numbersChance, numbersExpected, parseNumbers, parseTotoNumbers, totoChance } from "@/lib/lottery/view";

const LIFE = { pick: 8, of: 36 };

describe("numbers games, any N of M", () => {
  it("gives Magnum Life's top prize chance as 1 in C(36,8)", () => {
    expect(Math.round(1 / numbersChance(8, LIFE))).toBe(30_260_340);
    expect(numbersChance(1, LIFE)).toBeCloseTo(8 / 36, 12);
    expect(numbersChance(9, LIFE)).toBe(0);
    expect(numbersChance(0, LIFE)).toBe(0);
    expect(numbersExpected(100, 1, LIFE)).toBeCloseTo(22.2222, 3);
  });
  it("still gives TOTO the same figures", () => {
    expect(totoChance(6)).toBe(numbersChance(6, { pick: 6, of: 49 }));
    expect(Math.round(1 / totoChance(6))).toBe(13_983_816);
  });
  it("parses Life numbers from 1 to 36, up to eight of them", () => {
    expect(parseNumbers(["7", "36", "12"], LIFE)).toEqual(["07", "12", "36"]);
    expect(parseNumbers(["37"], LIFE)).toBeNull();
    expect(parseNumbers(["0"], LIFE)).toBeNull();
    expect(parseNumbers(["1", "2", "3", "4", "5", "6", "7", "8"], LIFE)).toHaveLength(8);
    expect(parseNumbers(["1", "2", "3", "4", "5", "6", "7", "8", "9"], LIFE)).toBeNull();
    expect(parseNumbers(["07", "7"], LIFE)).toBeNull();
    expect(parseNumbers([""], LIFE)).toBeNull();
  });
  it("keeps TOTO's own limits: 49 numbers, six at most", () => {
    expect(parseTotoNumbers(["49"])).toEqual(["49"]);
    expect(parseTotoNumbers(["50"])).toBeNull();
    expect(parseTotoNumbers(["1", "2", "3", "4", "5", "6", "7"])).toBeNull();
  });
  it("builds a frequency grid of 36 cells for Life, with chance 8/36 per draw", () => {
    const f = frequencyCells(new Map([[5, 40]]), 100, LIFE);
    expect(f.cells).toHaveLength(36);
    expect(f.expected).toBeCloseTo((100 * 8) / 36, 10);
    expect(f.cells.find((c) => c.n === 5)?.mark).toBe("above");
    expect(f.cells.find((c) => c.n === 6)?.mark).toBe("below");
    expect(frequencyCells(new Map(), 0, LIFE).cells.every((c) => c.mark === "near")).toBe(true);
  });
  it("keeps the 49-cell TOTO grid by default", () => {
    expect(frequencyCells(new Map(), 10).cells).toHaveLength(49);
  });
  it("lists exactly the numbers games, none of them a four-digit game", () => {
    expect(Object.keys(NUMBER_GAMES).sort()).toEqual(["my_magnum_life", "sg_toto"]);
    expect(numberGame("sg_4d")).toBeUndefined();
    expect(numberGame("my_magnum_4d")).toBeUndefined();
  });
  it.each([["English", en], ["Thai", th]])("has %s search text for every numbers game", (_n, messages) => {
    const lottery = (messages as { app: { lottery: Record<string, unknown> } }).app.lottery;
    const search = lottery.numSearch as Record<string, Record<string, string>>;
    for (const g of ALL_GAMES.filter((x) => numberGame(x))) for (const k of ["title", "help", "incomplete", "basis"]) expect(search[g]?.[k], `${g}.${k}`).toBeTruthy();
    expect(lottery.freqHintNoExtra).toBeTruthy();
    expect(lottery.listEmptyNoExtra).toBeTruthy();
    expect(String(lottery.tipSpread)).toContain("{total}");
  });
});
