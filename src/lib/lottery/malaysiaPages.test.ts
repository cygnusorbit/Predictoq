import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import { assessGame } from "@/lib/lottery/freshness";
import { buildDrawView, type StoredResult } from "@/lib/lottery/view";

const results = (tier: string, values: string[]): StoredResult[] => values.map((value, i) => ({ tier, position: i + 1, value }));

describe("Magnum 4D draw view", () => {
  const stored: StoredResult[] = [
    ...results("first", ["3400"]),
    ...results("second", ["6190"]),
    ...results("third", ["4815"]),
    ...results("special", ["8892", "6916"]),
    ...results("consolation", ["3406"]),
  ];
  const details = JSON.stringify({
    day: "WED",
    jackpot: "19065774.52",
    jackpot1: "19065774.52",
    jackpot2: "301122.86",
    jackpotWinners1: "0",
    jackpotWinners2: "2.5",
    mgold: "870385.91",
    goldJackpot1: "15407718.20",
    goldJackpot2: "213691.00",
    goldJackpotWinners1: "0",
  });

  it("shows the special group on the game page and not on a card", () => {
    const page = buildDrawView("my_magnum_4d", "460/26", "2026-12-09", details, stored, ["first", "second", "third", "special", "consolation"]);
    expect(page.tiers.map((t) => t.tier)).toEqual(["first", "second", "third", "special", "consolation"]);
    const card = buildDrawView("my_magnum_4d", "460/26", "2026-12-09", details, stored);
    expect(card.tiers.map((t) => t.tier)).toEqual(["first", "second", "third"]);
  });
  it("turns the jackpot amounts into prize rows (the gold prizes belong to the two gold games)", () => {
    const v = buildDrawView("my_magnum_4d", "460/26", "2026-12-09", details, stored);
    expect(v.jackpot).toBe("19065774.52");
    expect(v.groups).toEqual([
      { group: "jackpot1", amount: "19065774.52", winners: 0 },
      { group: "jackpot2", amount: "301122.86", winners: 2.5 },
    ]);
  });
  it("gives mgold its own view of the same draw: the 6-digit number and the mgold prize", () => {
    const v = buildDrawView("my_magnum_mgold", "460/26", "2026-12-09", details, stored);
    expect(v.tiers).toEqual([{ tier: "mgold", values: ["009015"] }]);
    expect(v.groups).toEqual([{ group: "mgold", amount: "870385.91", winners: null }]);
    expect(v.jackpot).toBeNull();
  });
  it("gives 4D Jackpot Gold its own view: the 6-digit number, the golden number and the two gold prizes", () => {
    const v = buildDrawView("my_magnum_jackpot_gold", "460/26", "2026-12-09", details, stored);
    expect(v.tiers).toEqual([{ tier: "mgold", values: ["009015"] }, { tier: "golden", values: ["04"] }]);
    expect(v.groups).toEqual([
      { group: "goldJackpot1", amount: "15407718.20", winners: 0 },
      { group: "goldJackpot2", amount: "213691.00", winners: null },
    ]);
    expect(v.jackpot).toBeNull();
  });
  it("leaves out prizes a draw never had, such as the gold prizes before 2014", () => {
    const old = JSON.stringify({ day: "SAT", jackpot: "1000.00", jackpot1: "1000.00", jackpot2: "50.00", jackpotWinners1: "1", jackpotWinners2: "3" });
    const v = buildDrawView("my_magnum_4d", "100/10", "2010-03-06", old, stored);
    expect(v.groups.map((g) => g.group)).toEqual(["jackpot1", "jackpot2"]);
  });
  it("copes with a draw that has no details at all", () => {
    const v = buildDrawView("my_magnum_4d", "1/86", "1986-01-01", "{}", stored);
    expect(v.groups).toEqual([]);
    expect(v.jackpot).toBeNull();
  });
  it("keeps Singapore prize groups exactly as stored", () => {
    const toto = JSON.stringify({ jackpot: "1270024.00", groups: [{ group: "1", amount: "1270024.00", winners: 1 }] });
    const v = buildDrawView("sg_toto", "4241", "2026-12-07", toto, results("main", ["01", "02", "03", "04", "05", "06"]));
    expect(v.groups).toEqual([{ group: "1", amount: "1270024.00", winners: 1 }]);
  });
  it("has a label for every prize row name in English", () => {
    const names = (en as { app: { lottery: { prizeName: Record<string, string> } } }).app.lottery.prizeName;
    for (const g of ["jackpot1", "jackpot2", "mgold", "goldJackpot1", "goldJackpot2"]) expect(names[g]).toBeTruthy();
  });
});

describe("Magnum freshness", () => {
  const NOW = new Date("2026-12-10T10:00:00Z");
  it("is current one day after a draw and overdue after more than five", () => {
    expect(assessGame("my_magnum_4d", [{ drawKey: "460/26", drawDate: "2026-12-09" }], NOW).overdue).toBe(false);
    expect(assessGame("my_magnum_4d", [{ drawKey: "450/26", drawDate: "2026-12-01" }], NOW).overdue).toBe(true);
  });
  it("never reports draw numbers missing, since Magnum numbers wrap and skip on closure days", () => {
    const rows = [{ drawKey: "460/26", drawDate: "2026-12-09" }, { drawKey: "458/26", drawDate: "2026-12-05" }];
    expect(assessGame("my_magnum_life", rows, NOW).missing).toEqual([]);
  });
  it("never calls the finished Powerball game overdue", () => {
    expect(assessGame("my_magnum_powerball", [{ drawKey: "41/18", drawDate: "2018-04-22" }], NOW).overdue).toBe(false);
  });
});
