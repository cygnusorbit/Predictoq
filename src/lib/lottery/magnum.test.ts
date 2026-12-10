import { describe, expect, it } from "vitest";
import { groupByGame, magnumPasses, normalizeMagnum, normalizeMagnumAll, parseMagnumDate, verifyMagnumGame, type MagnumRaw, type MagnumVDraw } from "@/lib/lottery/magnum";

/** A real draw as the operator's results service returned it (draw 460/26, Wednesday 9 Dec 2026). */
const LATEST: MagnumRaw = {
  DrawDate: "09/12/2026", DrawID: "460/26", DrawDay: "WED", DrawDayZh: "三",
  FirstPrize: "3400", SecondPrize: "6190", ThirdPrize: "4815",
  Special1: "8892", Special2: "8078", Special3: "4013", Special4: "8121", Special5: "6302", Special6: "6916", Special7: "8166", Special8: "8108", Special9: "4771", Special10: "9434",
  Console1: "3406", Console2: "1244", Console3: "5221", Console4: "5445", Console5: "1101", Console6: "1305", Console7: "8678", Console8: "0983", Console9: "3524", Console10: "6178",
  Powerball1: "", Powerball2: "",
  LifeNum1: "01", LifeNum2: "02", LifeNum3: "03", LifeNum4: "09", LifeNum5: "14", LifeNum6: "15", LifeNum7: "22", LifeNum8: "24", LifeBonusNum1: "20", LifeBonusNum2: "31",
  LifeWinnerCnt1: "0.0000000000", LifeWinnerCnt2: "0.0000000000",
  Jackpot1Amount: "19065774.52", Jackpot2Amount: "301122.86", Jackpot1Winner: "0.0037124152", Jackpot2Winner: "0.4972681806",
  mGold1Amount: "870385.91", GoldJackpot1Amount: "15407718.20", GoldJackpot2Amount: "213691.00", GoldJackpot1Winner: "0.0000", GoldJackpot2Winner: "0.2250",
  PowerballJackpot1Amount: "", PowerballJackpot2Amount: "", PowerballJackpot1aWinner: "", PowerballJackpot1bWinner: "", PowerballJackpot1cWinner: "", PowerballJackpot2Winner: "",
  Official: true,
};

const EMPTY_EXTRAS: MagnumRaw = {
  LifeNum1: "", LifeNum2: "", LifeNum3: "", LifeNum4: "", LifeNum5: "", LifeNum6: "", LifeNum7: "", LifeNum8: "", LifeBonusNum1: "", LifeBonusNum2: "", LifeWinnerCnt1: "", LifeWinnerCnt2: "",
  Jackpot1Amount: "", Jackpot2Amount: "", Jackpot1Winner: "", Jackpot2Winner: "",
  mGold1Amount: "", GoldJackpot1Amount: "", GoldJackpot2Amount: "", GoldJackpot1Winner: "", GoldJackpot2Winner: "",
};

const raw = (over: MagnumRaw = {}): MagnumRaw => ({ ...LATEST, ...over });
/** Draw from before Magnum Life, the jackpots and Powerball existed. */
const oldDraw = (over: MagnumRaw = {}): MagnumRaw => raw({ DrawDate: "05/03/2003", DrawID: "40/03", DrawDay: "WED", ...EMPTY_EXTRAS, ...over });
const POWERBALL: MagnumRaw = {
  DrawDate: "31/12/2016", DrawID: "756/16", DrawDay: "SAT", ...EMPTY_EXTRAS,
  Powerball1: "27", Powerball2: "74", PowerballJackpot1Amount: "8060170.65", PowerballJackpot2Amount: "100000.00",
  PowerballJackpot1aWinner: "0", PowerballJackpot1bWinner: "0", PowerballJackpot1cWinner: "0", PowerballJackpot2Winner: "0",
};

describe("Magnum dates", () => {
  it("reads day/month/year", () => {
    expect(parseMagnumDate("09/12/2026")).toBe("2026-12-09");
    expect(parseMagnumDate("29/02/2024")).toBe("2024-02-29");
  });
  it("rejects unreal or unreadable dates", () => {
    expect(() => parseMagnumDate("29/02/2026")).toThrow();
    expect(() => parseMagnumDate("2026-12-09")).toThrow();
    expect(() => parseMagnumDate("9/12/2026")).toThrow();
    expect(() => parseMagnumDate("")).toThrow();
  });
});

describe("Magnum normalize", () => {
  it("turns the latest real draw into a 4D draw and a Life draw", () => {
    const draws = normalizeMagnum(LATEST);
    expect(draws.map((d) => d.gameCode)).toEqual(["my_magnum_4d", "my_magnum_life"]);
    const four = draws[0]!;
    expect(four.drawKey).toBe("460/26");
    expect(four.drawDate).toBe("2026-12-09");
    expect(four.results).toHaveLength(23);
    expect(four.results.filter((r) => r.tier === "special")).toHaveLength(10);
    expect(four.results.find((r) => r.tier === "first")?.value).toBe("3400");
    expect(four.results.find((r) => r.tier === "consolation" && r.position === 8)?.value).toBe("0983"); // a leading zero must survive
    expect(four.details).toMatchObject({
      day: "WED", jackpot: "19065774.52", jackpot1: "19065774.52", jackpot2: "301122.86",
      jackpotWinners1: "0.0037124152", mgold: "870385.91", goldJackpot1: "15407718.20", goldJackpotWinners2: "0.2250",
    });
    const life = draws[1]!;
    expect(life.results.filter((r) => r.tier === "main").map((r) => r.value)).toEqual(["01", "02", "03", "09", "14", "15", "22", "24"]);
    expect(life.results.filter((r) => r.tier === "bonus").map((r) => r.value)).toEqual(["20", "31"]);
    expect(life.drawKey).toBe("460/26");
  });

  it("stores only the 4D draw for an old night, with no invented jackpots", () => {
    const draws = normalizeMagnum(oldDraw());
    expect(draws).toHaveLength(1);
    expect(draws[0]!.details).toEqual({ day: "WED" });
  });

  it("reads a Powerball night", () => {
    const draws = normalizeMagnum(raw(POWERBALL));
    expect(draws.map((d) => d.gameCode)).toEqual(["my_magnum_4d", "my_magnum_powerball"]);
    const pb = draws[1]!;
    expect(pb.results.map((r) => r.value)).toEqual(["27", "74"]);
    expect(pb.details).toMatchObject({ jackpot: "8060170.65", jackpot2: "100000.00", winners1a: "0", winners2: "0" });
  });

  it("refuses a draw day that does not match the date", () => {
    expect(() => normalizeMagnum(raw({ DrawDay: "SAT" }))).toThrow(/does not match the date/);
  });
  it("refuses a result the operator marks as not official", () => {
    expect(() => normalizeMagnum(raw({ Official: false }))).toThrow(/not official/);
  });
  it("accepts a special draw number such as S01/88", () => {
    const draws = normalizeMagnum(oldDraw({ DrawID: "S01/88", DrawDate: "27/07/1988", DrawDay: "WED" }));
    expect(draws[0]!.drawKey).toBe("S01/88");
  });
  it("refuses a bad draw number, a short prize number and an empty prize", () => {
    expect(() => normalizeMagnum(raw({ DrawID: "460" }))).toThrow(/bad draw number/);
    expect(() => normalizeMagnum(raw({ FirstPrize: "340" }))).toThrow(/FirstPrize must be 4 digits/);
    expect(() => normalizeMagnum(raw({ Special7: "" }))).toThrow(/Special7/);
    expect(() => normalizeMagnum(raw({ Console10: "61x8" }))).toThrow(/Console10/);
  });
  it("refuses a partly filled game instead of guessing", () => {
    expect(() => normalizeMagnum(raw({ LifeNum8: "" }))).toThrow(/Magnum Life is partly filled/);
    expect(() => normalizeMagnum(raw({ Jackpot2Amount: "" }))).toThrow(/4D Jackpot is partly filled/);
    expect(() => normalizeMagnum(raw({ mGold1Amount: "" }))).toThrow(/mgold and 4D Jackpot Gold is partly filled/);
    expect(() => normalizeMagnum(raw({ ...POWERBALL, Powerball2: "" }))).toThrow(/Powerball is partly filled/);
  });
  it("refuses impossible Magnum Life numbers", () => {
    expect(() => normalizeMagnum(raw({ LifeNum1: "37" }))).toThrow(/1 to 36/);
    expect(() => normalizeMagnum(raw({ LifeNum1: "00" }))).toThrow(/1 to 36/);
    expect(() => normalizeMagnum(raw({ LifeBonusNum1: "01" }))).toThrow(/repeated/); // bonus equals a main number
  });
  it("refuses a money amount that is not a number", () => {
    expect(() => normalizeMagnum(raw({ Jackpot1Amount: "abc" }))).toThrow(/Jackpot1Amount is not an amount/);
    expect(() => normalizeMagnum(raw({ Jackpot1Winner: "-1" }))).toThrow(/Jackpot1Winner/);
  });
});

describe("Magnum normalizeMagnumAll", () => {
  it("keeps good draws, reports bad ones with their draw number, and flags a draw listed twice", () => {
    const r = normalizeMagnumAll([LATEST, oldDraw({ FirstPrize: "12" }), raw(), oldDraw({ DrawID: "41/03", DrawDate: "08/03/2003", DrawDay: "SAT" })]);
    expect(r.draws.map((d) => `${d.gameCode}:${d.drawKey}`)).toEqual(["my_magnum_4d:460/26", "my_magnum_life:460/26", "my_magnum_4d:41/03"]);
    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toContain("40/03");
    expect(r.errors[1]).toContain("listed twice");
  });
  it("copes with junk rows", () => {
    const r = normalizeMagnumAll([{} as MagnumRaw, null as unknown as MagnumRaw]);
    expect(r.draws).toEqual([]);
    expect(r.errors).toHaveLength(2);
  });
});

const fourDraw = (key: string, date: string): MagnumVDraw => ({
  drawKey: key, drawDate: date,
  results: [
    { tier: "first", position: 1, value: "1111" }, { tier: "second", position: 1, value: "2222" }, { tier: "third", position: 1, value: "3333" },
    ...Array.from({ length: 10 }, (_, i) => ({ tier: "special", position: i + 1, value: "4444" })),
    ...Array.from({ length: 10 }, (_, i) => ({ tier: "consolation", position: i + 1, value: "5555" })),
  ],
});

describe("Magnum verification", () => {
  it("passes clean draws, with the number running on across a year boundary", () => {
    const v = verifyMagnumGame("my_magnum_4d", [fourDraw("304/25", "2025-12-27"), fourDraw("305/25", "2025-12-28"), fourDraw("306/26", "2026-01-03"), fourDraw("307/26", "2026-01-04")]);
    expect(magnumPasses(v)).toBe(true);
    expect(v.gaps).toEqual([]);
    expect(v.numberNotes).toEqual([]);
    expect(v.from).toBe("2025-12-27");
    expect(v.to).toBe("2026-01-04");
    expect(v.source).toContain("Single official source");
  });
  it("accepts the counter going from 999 back to 1", () => {
    const v = verifyMagnumGame("my_magnum_4d", [fourDraw("998/24", "2024-02-17"), fourDraw("999/24", "2024-02-18"), fourDraw("001/24", "2024-02-21")]);
    expect(v.numberNotes).toEqual([]);
    expect(magnumPasses(v)).toBe(true);
  });
  it("lists a skipped number as a note, not a failure (the operator's own numbering has some)", () => {
    const v = verifyMagnumGame("my_magnum_4d", [fourDraw("100/26", "2026-12-02"), fourDraw("102/26", "2026-12-06")]);
    expect(v.numberNotes).toEqual(["skipped 1 number(s) between 100/26 (2026-12-02) and 102/26 (2026-12-06)"]);
    expect(magnumPasses(v)).toBe(true);
  });
  it("lists a number that goes backwards as a note", () => {
    const v = verifyMagnumGame("my_magnum_4d", [fourDraw("101/26", "2026-12-02"), fourDraw("100/26", "2026-12-05")]);
    expect(v.numberNotes[0]).toContain("out of order");
    expect(magnumPasses(v)).toBe(true);
  });
  it("fails a hole inside a year before 2007, when every year counted from 1", () => {
    const v = verifyMagnumGame("my_magnum_4d", [fourDraw("001/90", "1990-01-02"), fourDraw("003/90", "1990-01-09")]);
    expect(v.missingKeys).toEqual(["2/90"]);
    expect(magnumPasses(v)).toBe(false);
  });
  it("does not count extra draws (900 and up, or S01) as part of a year's run", () => {
    const v = verifyMagnumGame("my_magnum_4d", [fourDraw("S01/88", "1988-01-05"), fourDraw("001/90", "1990-01-02"), fourDraw("901/90", "1990-01-05"), fourDraw("002/90", "1990-01-09")]);
    expect(v.missingKeys).toEqual([]);
    expect(v.numberNotes).toEqual([]);
    expect(magnumPasses(v)).toBe(true);
  });
  it("fails a draw number whose year is not the draw date's year, and one that cannot be read", () => {
    expect(magnumPasses(verifyMagnumGame("my_magnum_4d", [fourDraw("100/25", "2026-12-02")]))).toBe(false);
    expect(magnumPasses(verifyMagnumGame("my_magnum_4d", [fourDraw("hello", "2026-12-02")]))).toBe(false);
  });
  it("finds a wrong prize count and a repeated draw", () => {
    const short = fourDraw("1/26", "2026-12-02");
    short.results.pop();
    expect(magnumPasses(verifyMagnumGame("my_magnum_4d", [short]))).toBe(false);
    expect(magnumPasses(verifyMagnumGame("my_magnum_4d", [fourDraw("1/26", "2026-12-02"), fourDraw("1/26", "2026-12-05")]))).toBe(false);
  });
  it("lists a long gap without failing the game", () => {
    const v = verifyMagnumGame("my_magnum_4d", [fourDraw("10/20", "2020-03-14"), fourDraw("11/20", "2020-06-10")]);
    expect(v.gaps).toEqual([{ from: "2020-03-14", to: "2020-06-10", days: 88 }]);
    expect(magnumPasses(v)).toBe(true);
  });
  it("verifies Life draws, and rejects a repeated number", () => {
    const life = (key: string, date: string, nums: string[]): MagnumVDraw => ({
      drawKey: key, drawDate: date,
      results: [...nums.slice(0, 8).map((v, i) => ({ tier: "main", position: i + 1, value: v })), ...nums.slice(8).map((v, i) => ({ tier: "bonus", position: i + 1, value: v }))],
    });
    const good = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"];
    expect(magnumPasses(verifyMagnumGame("my_magnum_life", [life("1/26", "2026-12-02", good)]))).toBe(true);
    expect(magnumPasses(verifyMagnumGame("my_magnum_life", [life("1/26", "2026-12-02", [...good.slice(0, 9), "09"])]))).toBe(false);
    expect(magnumPasses(verifyMagnumGame("my_magnum_life", [life("1/26", "2026-12-02", [...good.slice(0, 9), "40"])]))).toBe(false);
  });
  it("groups normalized draws by game and ignores other games", () => {
    const g = groupByGame([...normalizeMagnum(LATEST), ...normalizeMagnum(raw(POWERBALL))]);
    expect([...g.keys()].sort()).toEqual(["my_magnum_4d", "my_magnum_life", "my_magnum_powerball"]);
    expect(g.get("my_magnum_4d")).toHaveLength(2);
  });
});
