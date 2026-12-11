import { describe, expect, it } from "vitest";
import { cleanList, gameOfListKey, MAX_ITEMS, parseList, validListKey } from "./rules";

describe("My numbers rules", () => {
  it("accepts the keys the search boxes use", () => {
    for (const k of ["predictoq.4d.numbers", "predictoq.4d.numbers.my_magnum_4d", "predictoq.toto.numbers", "predictoq.th_glo.numbers"]) expect(validListKey(k)).toBe(true);
  });
  it("refuses other keys", () => {
    for (const k of ["", "other.key", "predictoq.", "predictoq.4d/../x", "predictoq.A", `predictoq.${"a".repeat(80)}`, 5]) expect(validListKey(k)).toBe(false);
  });
  it("keeps valid numbers once, in order, up to the limit", () => {
    expect(cleanList(["1234", "1234", "12 34 45", "01 02 + 03", "<b>", 7, "12  34", ""])).toEqual(["1234", "12 34 45", "01 02 + 03"]);
    expect(cleanList(Array.from({ length: 40 }, (_, i) => String(1000 + i)))).toHaveLength(MAX_ITEMS);
    expect(cleanList("1234")).toEqual([]);
  });
  it("applies the box's own check", () => {
    expect(cleanList(["1234", "123456"], (x) => /^\d{4}$/.test(x))).toEqual(["1234"]);
  });
  it("reads broken text as empty", () => {
    expect(parseList("{")).toEqual([]);
    expect(parseList(null)).toEqual([]);
    expect(parseList('["0001"]')).toEqual(["0001"]);
  });
});

describe("game of a saved list", () => {
  const games = ["sg_4d", "sg_toto", "th_glo", "my_magnum_4d", "my_magnum_mgold", "my_magnum_life"];
  it("reads every key the search boxes write", () => {
    expect(gameOfListKey("predictoq.4d.numbers", games)).toBe("sg_4d");
    expect(gameOfListKey("predictoq.toto.numbers", games)).toBe("sg_toto");
    expect(gameOfListKey("predictoq.4d.numbers.my_magnum_4d", games)).toBe("my_magnum_4d");
    expect(gameOfListKey("predictoq.gold.numbers.my_magnum_mgold", games)).toBe("my_magnum_mgold");
    expect(gameOfListKey("predictoq.th_glo.numbers", games)).toBe("th_glo");
    expect(gameOfListKey("predictoq.my_magnum_life.numbers", games)).toBe("my_magnum_life");
  });
  it("returns null for anything else", () => {
    expect(gameOfListKey("predictoq.us_lotto.numbers", games)).toBeNull();
    expect(gameOfListKey("predictoq.4d.numbers.xx", games)).toBeNull();
  });
});
