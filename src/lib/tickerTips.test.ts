import { describe, expect, it } from "vitest";
import { tickerTips } from "@/lib/tickerTips";

describe("ticker tips", () => {
  it("shows only the general tips while the lottery is off", () => {
    expect(tickerTips({ lottery: false, malaysia: true }).map((t) => t.key)).toEqual(["markets", "library"]);
  });
  it("adds the lottery tip when the lottery is on", () => {
    expect(tickerTips({ lottery: true, malaysia: false }).map((t) => t.key)).toEqual(["markets", "library", "lotterySearch"]);
  });
  it("adds the Malaysia update only when the lottery and a Malaysian game are on", () => {
    const all = tickerTips({ lottery: true, malaysia: true });
    expect(all.map((t) => t.key)).toEqual(["markets", "library", "lotterySearch", "malaysia"]);
    expect(all[3]?.kind).toBe("update");
  });
});
