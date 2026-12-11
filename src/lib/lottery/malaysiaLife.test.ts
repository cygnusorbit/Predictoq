import { describe, expect, it } from "vitest";
import { ALL_GAMES, COUNTRIES, NUMBER_GAMES, PICK_GAMES, findCountry, gameFromParam, numberGame } from "@/lib/lottery/countries";
import { SUMMARY_TIERS, buildDrawView, type StoredResult } from "@/lib/lottery/view";

const rows = (tier: string, values: string[]): StoredResult[] => values.map((value, i) => ({ tier, position: i + 1, value }));

describe("Magnum Life", () => {
  const stored = [...rows("main", ["03", "07", "11", "19", "22", "28", "31", "36"]), ...rows("bonus", ["05", "14"])];
  it("is listed under Malaysia next to Magnum 4D, with its own address name", () => {
    expect(findCountry("my")?.games.filter((g) => g !== "my_magnum_mgold" && g !== "my_magnum_jackpot_gold").slice(0, 2)).toEqual(["my_magnum_4d", "my_magnum_life"]);
    expect(gameFromParam("magnum-life")).toBe("my_magnum_life");
    expect(ALL_GAMES).toContain("my_magnum_life");
    expect(COUNTRIES.flatMap((c) => c.games).filter((g) => g === "my_magnum_life")).toHaveLength(1);
  });
  it("is an 8-of-36 game with two bonus numbers, like TOTO is 6-of-49 with one", () => {
    expect(numberGame("my_magnum_life")).toEqual({ pick: 8, of: 36, bonus: 2, bonusTier: "bonus" });
    expect(numberGame("sg_toto")).toEqual({ pick: 6, of: 49, bonus: 1, bonusTier: "additional" });
    expect(numberGame("sg_4d")).toBeUndefined();
    expect(Object.keys(NUMBER_GAMES).sort()).toEqual(["my_magnum_life", "sg_toto"]);
  });
  it("gives no picks for Malaysian games", () => {
    expect(PICK_GAMES).not.toContain("my_magnum_life");
  });
  it("shows the eight main numbers and both bonus numbers on a card", () => {
    const v = buildDrawView("my_magnum_life", "12/19", "2019-01-02", JSON.stringify({ day: "WED", winners1: "0", winners2: "1" }), stored);
    expect(v.tiers.map((t) => t.tier)).toEqual(SUMMARY_TIERS.my_magnum_life);
    expect(v.tiers.find((t) => t.tier === "main")?.values).toHaveLength(8);
    expect(v.tiers.find((t) => t.tier === "bonus")?.values).toEqual(["05", "14"]);
    expect(v.jackpot).toBeNull();
    expect(v.groups).toEqual([]);
  });
});
