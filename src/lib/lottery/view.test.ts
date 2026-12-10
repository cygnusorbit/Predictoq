import { describe, expect, it } from "vitest";
import { CHANCE_ONE_IN, findCountry, gameFromParam } from "@/lib/lottery/countries";
import {
  accuracyRating,
  buildDrawView,
  extremes,
  formatAmount,
  formatDrawDate,
  choose,
  countByTier,
  parseTotoNumbers,
  thaiExpected,
  thaiTiersFor,
  totoChance,
  totoExpected,
  fourDExpected,
  otherOrders,
  pageWindow,
  yearsBetween,
  parseFind,
  parsePage,
  formatRating,
  frequencyCells,
  matchedCount,
  meterPercent,
  parsePickNumbers,
  TOTO_EXPECTED_MATCHES,
} from "@/lib/lottery/view";

describe("buildDrawView", () => {
  const results = [
    { tier: "main", position: 2, value: "14" },
    { tier: "main", position: 1, value: "12" },
    { tier: "additional", position: 1, value: "40" },
    { tier: "other", position: 1, value: "99" },
  ];
  it("orders by position and shows only summary tiers", () => {
    const v = buildDrawView("sg_toto", "4241", "2026-12-07", JSON.stringify({ jackpot: "1270024.00" }), results);
    expect(v.tiers).toEqual([
      { tier: "main", values: ["12", "14"] },
      { tier: "additional", values: ["40"] },
    ]);
    expect(v.jackpot).toBe("1270024.00");
  });
  it("survives broken details text", () => {
    expect(buildDrawView("sg_toto", "1", "2026-01-01", "not json", results).jackpot).toBeNull();
  });
  it("drops tiers with no numbers", () => {
    expect(buildDrawView("sg_4d", "5", "2026-01-01", "{}", results).tiers).toEqual([]);
  });
});

describe("amounts and rating", () => {
  it("formats amounts", () => {
    expect(formatAmount("1270024.00")).toBe("1,270,024");
    expect(formatAmount(null)).toBeNull();
    expect(formatAmount("abc")).toBeNull();
  });
  it("chance gives a rating of 1", () => {
    expect(accuracyRating(TOTO_EXPECTED_MATCHES)).toBe(1);
    expect(formatRating(0.84)).toBe("1.14");
  });
  it("keeps the meter inside 0 to 100", () => {
    expect(meterPercent(0)).toBe(0);
    expect(meterPercent(TOTO_EXPECTED_MATCHES)).toBeCloseTo(20, 5);
    expect(meterPercent(100)).toBe(100);
  });
});

describe("frequency", () => {
  it("marks numbers against chance", () => {
    const counts = new Map<number, number>([[1, 60], [2, 5]]);
    const f = frequencyCells(counts, 100);
    expect(f.cells).toHaveLength(49);
    expect(f.cells[0]).toEqual({ n: 1, count: 60, mark: "above" });
    expect(f.cells[1]).toEqual({ n: 2, count: 5, mark: "below" });
    expect(f.expected).toBeCloseTo(12.2449, 3);
  });
  it("marks everything near when there are no draws", () => {
    expect(frequencyCells(new Map(), 0).cells.every((c) => c.mark === "near")).toBe(true);
  });
  it("finds most and least drawn", () => {
    const f = frequencyCells(new Map([[7, 20], [9, 1]]), 100);
    const e = extremes(f.cells);
    expect(e?.most.n).toBe(7);
    expect(e?.least.count).toBe(0);
    expect(extremes([])).toBeNull();
  });
});

describe("picks", () => {
  it("pads single digits", () => {
    expect(parsePickNumbers("7 14  21")).toEqual(["07", "14", "21"]);
  });
  it("counts matches", () => {
    expect(matchedCount(["01", "02", "03"], ["02", "03", "09"])).toBe(2);
  });
});

describe("countries", () => {
  it("finds known countries only", () => {
    expect(findCountry("sg")?.games).toEqual(["sg_toto", "sg_4d"]);
    expect(findCountry("xx")).toBeUndefined();
  });
  it("accepts a game code or short name", () => {
    expect(gameFromParam("toto")).toBe("sg_toto");
    expect(gameFromParam("th_glo")).toBe("th_glo");
    expect(gameFromParam("nope")).toBeUndefined();
  });
  it("TOTO chance is 1 in 13,983,816", () => {
    expect(CHANCE_ONE_IN.sg_toto).toBe(13983816);
  });
});

describe("formatDrawDate", () => {
  it("shows weekday, day, month and year", () => {
    expect(formatDrawDate("2026-12-06")).toBe("Sun, 06 Dec 2026");
    expect(formatDrawDate("nope")).toBe("nope");
  });
});

describe("history paging", () => {
  it("keeps first, last and neighbours with gaps", () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(5, 20)).toEqual([1, null, 4, 5, 6, null, 20]);
    expect(pageWindow(2, 20)).toEqual([1, 2, 3, null, 20]);
    expect(pageWindow(20, 20)).toEqual([1, null, 19, 20]);
  });
  it("parses columns and page safely", () => {
    expect(parsePage("7", 3)).toBe(3);
    expect(parsePage("0", 3)).toBe(1);
    expect(parsePage("x", 3)).toBe(1);
  });
});

describe("draw search", () => {
  it("reads draw numbers", () => {
    expect(parseFind("5570")).toEqual({ kind: "key", key: "5570" });
    expect(parseFind(" Draw #5570 ")).toEqual({ kind: "key", key: "5570" });
  });
  it("reads dates in two layouts", () => {
    expect(parseFind("2026-12-05")).toEqual({ kind: "date", date: "2026-12-05" });
    expect(parseFind("5/12/2026")).toEqual({ kind: "date", date: "2026-12-05" });
  });
  it("rejects nonsense and impossible dates", () => {
    expect(parseFind("")).toBeNull();
    expect(parseFind("hello")).toBeNull();
    expect(parseFind("31/02/2026")).toBeNull();
  });
});

describe("4D number search helpers", () => {
  it("expects one win per 10,000 prizes", () => {
    expect(fourDExpected(128000)).toBeCloseTo(12.8, 5);
  });
  it("counts hits per tier in prize order", () => {
    const rows = countByTier([{ tier: "starter" }, { tier: "first" }, { tier: "starter" }]);
    expect(rows.map((x) => x.tier)).toEqual(["first", "second", "third", "starter", "consolation"]);
    expect(rows.map((x) => x.count)).toEqual([1, 0, 0, 2, 0]);
  });
  it("uses the special group for Magnum", () => {
    const rows = countByTier([{ tier: "special" }, { tier: "special" }, { tier: "consolation" }], "special");
    expect(rows.map((x) => x.tier)).toEqual(["first", "second", "third", "special", "consolation"]);
    expect(rows.map((x) => x.count)).toEqual([0, 0, 0, 2, 1]);
  });
});

describe("other orders of a number", () => {
  it("lists each different order once, without the number itself", () => {
    const all = otherOrders("1234");
    expect(all).toHaveLength(23);
    expect(all.includes("1234")).toBe(false);
    expect(all.includes("4321")).toBe(true);
    expect(otherOrders("1122")).toHaveLength(5);
    expect(otherOrders("1111")).toHaveLength(0);
  });
});

describe("yearsBetween", () => {
  it("gives years with one decimal", () => {
    expect(yearsBetween("2014-01-01", "2026-12-06")).toBe(12.9);
    expect(yearsBetween("2026-01-01", "2026-12-31")).toBe(1);
  });
  it("is 0 for bad dates or the wrong order", () => {
    expect(yearsBetween("nope", "2026-12-06")).toBe(0);
    expect(yearsBetween("2026-12-06", "2014-01-01")).toBe(0);
  });
});

describe("number search maths", () => {
  it("counts combinations", () => {
    expect(choose(49, 6)).toBe(13983816);
    expect(choose(6, 2)).toBe(15);
  });
  it("gives the TOTO chance for k numbers", () => {
    expect(totoChance(1)).toBeCloseTo(6 / 49, 10);
    expect(1 / totoChance(6)).toBe(13983816);
    expect(totoExpected(100, 1)).toBeCloseTo(12.2449, 3);
  });
  it("knows which Thai tiers a number can match", () => {
    expect(thaiTiersFor(6)?.perDraw).toBe(168);
    expect(thaiTiersFor(3)?.tiers).toEqual(["last3f", "last3b"]);
    expect(thaiTiersFor(2)?.tiers).toEqual(["last2"]);
    expect(thaiTiersFor(4)).toBeNull();
    expect(thaiExpected(245, 2)).toBeCloseTo(2.45, 5);
    expect(thaiExpected(245, 3)).toBeCloseTo(0.98, 5);
  });
  it("parses TOTO numbers", () => {
    expect(parseTotoNumbers(["7", "12", ""])).toEqual(["07", "12"]);
    expect(parseTotoNumbers(["50"])).toBeNull();
    expect(parseTotoNumbers(["07", "7"])).toBeNull();
    expect(parseTotoNumbers([""])).toBeNull();
  });
});
