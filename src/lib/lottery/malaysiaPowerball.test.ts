import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import th from "../../../messages/th.json";
import { COUNTRIES, findCountry, gameFromParam, hasPicks } from "@/lib/lottery/countries";
import { MAX_QUIET_DAYS } from "@/lib/lottery/freshness";
import { buildDrawView, type StoredResult } from "@/lib/lottery/view";

const balls: StoredResult[] = [{ tier: "ball", position: 1, value: "07" }, { tier: "ball", position: 2, value: "31" }];

describe("Magnum Powerball history", () => {
  it("is listed under Malaysia with its own address name and no picks", () => {
    expect(findCountry("my")?.games).toEqual(["my_magnum_4d", "my_magnum_mgold", "my_magnum_jackpot_gold", "my_magnum_life", "my_magnum_powerball"]);
    expect(gameFromParam("magnum-powerball")).toBe("my_magnum_powerball");
    expect(hasPicks("my_magnum_powerball")).toBe(false);
    expect(COUNTRIES.flatMap((c) => c.games).filter((g) => g === "my_magnum_powerball")).toHaveLength(1);
  });
  it("shows both balls and two jackpot rows, without a winner count it cannot explain", () => {
    const details = JSON.stringify({ day: "SUN", jackpot: "5000000.00", jackpot1: "5000000.00", jackpot2: "100000.00", winners1a: "0", winners1b: "0", winners1c: "1", winners2: "2" });
    const v = buildDrawView("my_magnum_powerball", "30/18", "2018-04-22", details, balls);
    expect(v.tiers.map((t) => t.tier)).toEqual(["ball"]);
    expect(v.tiers[0]?.values).toEqual(["07", "31"]);
    expect(v.jackpot).toBe("5000000.00");
    expect(v.groups).toEqual([
      { group: "powerJackpot1", amount: "5000000.00", winners: null },
      { group: "powerJackpot2", amount: "100000.00", winners: 2 },
    ]);
  });
  it("copes with a draw that has no amounts", () => {
    expect(buildDrawView("my_magnum_powerball", "1/10", "2010-01-03", "{}", balls).groups).toEqual([]);
  });
  it("is never overdue, since the game ended", () => {
    expect(MAX_QUIET_DAYS.my_magnum_powerball).toBe(Number.POSITIVE_INFINITY);
  });
  it.each([["English", en], ["Thai", th]])("has %s labels for the Powerball rows and the ended notice", (_n, messages) => {
    const l = (messages as { app: { lottery: Record<string, unknown> } }).app.lottery;
    const names = l.prizeName as Record<string, string>;
    expect(names.powerJackpot1).toBeTruthy();
    expect(names.powerJackpot2).toBeTruthy();
    expect(String(l.endedNote)).toContain("{date}");
    expect(l.endedBadge).toBeTruthy();
  });
});
