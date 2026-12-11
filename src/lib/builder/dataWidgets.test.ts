import { describe, expect, it } from "vitest";
import { FREQUENCY_GAMES, marketRows } from "./dataWidgets";

describe("data widget choices", () => {
  it("offers the frequency grid only for number-pool games", () => {
    expect(FREQUENCY_GAMES).toContain("sg_toto");
    expect(FREQUENCY_GAMES).not.toContain("sg_4d");
    expect(FREQUENCY_GAMES).not.toContain("th_glo");
  });
  it("keeps the row count inside 1 to 30", () => {
    expect(marketRows(5)).toBe(5);
    expect(marketRows(0)).toBe(1);
    expect(marketRows(99)).toBe(30);
    expect(marketRows("7")).toBe(10);
    expect(marketRows(Number.NaN)).toBe(10);
  });
});
