import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/lottery/csvImport";
import { MY_JACKPOT_HEADERS, MY_RESULT_HEADERS, fiveDLower, importMalaysia } from "@/lib/lottery/myImport";

const D = ["6222/26", "2026-12-06"];
const rows = (game: string, tier: string, nums: string[]) => nums.map((n, i) => [game, ...D, tier, String(i + 1), n]);
const results = toCsv([
  MY_RESULT_HEADERS,
  ...rows("toto_4d", "first", ["5537"]), ...rows("toto_4d", "second", ["4862"]), ...rows("toto_4d", "third", ["7722"]),
  ...rows("toto_4d", "special", ["8335", "9445", "2309", "2879", "2878", "4373", "8198", "4950", "1168", "8934"]),
  ...rows("toto_4d", "consolation", ["6337", "2066", "1972", "6382", "5599", "0345", "1586", "1289", "2855", "8774"]),
  ...rows("toto_5d", "first", ["88119"]), ...rows("toto_5d", "second", ["91963"]), ...rows("toto_5d", "third", ["63762"]),
  ...rows("toto_6d", "first", ["831458"]),
  ...rows("star_650", "main", ["13", "24", "28", "29", "31", "50"]), ...rows("star_650", "bonus", ["04"]),
  ...rows("power_655", "main", ["09", "15", "25", "28", "41", "52"]),
  ...rows("supreme_658", "main", ["27", "31", "32", "34", "37", "45"]),
]);
const jackpots = toCsv([
  MY_JACKPOT_HEADERS,
  ["toto_4d", ...D, "jackpot_1", "9111242.50"], ["toto_4d", ...D, "jackpot_2", "171,137.56"],
  ["star_650", ...D, "jackpot_1", "RM 1,314,195.16"], ["star_650", ...D, "jackpot_2", "100000.00"],
  ["power_655", ...D, "jackpot", "4303912.64"], ["supreme_658", ...D, "jackpot", "14714705.22"],
]);

describe("Malaysia vendor import", () => {
  it("accepts the real draw 6222/26", () => {
    const out = importMalaysia(results, jackpots);
    expect(out.errors).toEqual([]);
    expect(out.draws).toHaveLength(6);
    expect(out.draws.find((d) => d.game === "toto_4d")?.jackpots.jackpot_2).toBe("171137.56");
  });
  it("works out 5D lower prizes from the first prize", () => {
    expect(fiveDLower("43337")).toEqual({ fourth: "3337", fifth: "337", sixth: "37" });
  });
  it("rejects a 4D number that lost its leading zero", () => {
    const bad = results.replace("0345", "345");
    expect(importMalaysia(bad, jackpots).errors.join(" ")).toContain("exactly 4 digits");
  });
  it("rejects a lotto number outside the pool", () => {
    const out = importMalaysia(results.replace("supreme_658,6222/26,2026-12-06,main,6,45", "supreme_658,6222/26,2026-12-06,main,6,59"), jackpots);
    expect(out.errors.join(" ")).toContain("01 to 58");
  });
  it("reports a missing jackpot and a wrong draw number form", () => {
    const noJackpot = importMalaysia(results, toCsv([MY_JACKPOT_HEADERS]));
    expect(noJackpot.errors.join(" ")).toContain("jackpot_1 is missing");
    expect(importMalaysia(results.replace(/6222\/26/g, "6222"), jackpots).errors[0]).toContain("6222/26");
  });
  it("drops a draw whose 5D has too few numbers", () => {
    const bad = results.replace("toto_5d,6222/26,2026-12-06,third,1,63762\r\n", "");
    const out = importMalaysia(bad, jackpots);
    expect(out.errors.join(" ")).toContain("Toto 5D 6222/26: third needs 1");
    expect(out.draws.some((d) => d.game === "toto_5d")).toBe(false);
  });
});
