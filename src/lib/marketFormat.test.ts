import { describe, expect, it } from "vitest";
import { dedupeByDate, formatChange, formatDelta, formatValue, groupOf, summarize } from "@/lib/marketFormat";

describe("groupOf", () => {
  it("puts each series in its tab", () => {
    expect(groupOf("CFTC_WTI_NONCOMM_NET")).toBe("Positioning");
    expect(groupOf("CFTC_CORN_OPEN_INTEREST")).toBe("Positioning");
    expect(groupOf("CRUDE_STOCKS_US")).toBe("Inventory");
    expect(groupOf("NATGAS_STORAGE_L48")).toBe("Inventory");
    expect(groupOf("ILLINOIS_CORN_CASH_CHICAGO")).toBe("Grains");
    expect(groupOf("CORN_CONDITION_GOOD")).toBe("Grains");
    expect(groupOf("WTI_SPOT")).toBe("Energy");
    expect(groupOf("HENRY_HUB_SPOT")).toBe("Energy");
  });
});

describe("summarize", () => {
  it("returns null for no data", () => {
    expect(summarize([])).toBeNull();
  });

  it("has no move with a single point", () => {
    expect(summarize([{ date: "2026-01-02", value: 5 }])).toEqual({ last: 5, prev: null, change: null, changePct: null, latestDate: "2026-01-02" });
  });

  it("computes the percent move from the previous point", () => {
    const s = summarize([{ date: "2026-01-02", value: 80 }, { date: "2026-01-05", value: 84 }]);
    expect(s?.change).toBe(4);
    expect(s?.changePct).toBeCloseTo(5, 6);
  });

  it("uses the absolute previous value for negative series", () => {
    const s = summarize([{ date: "a", value: -100 }, { date: "b", value: -80 }]);
    expect(s?.changePct).toBeCloseTo(20, 6);
  });

  it("gives no percent when the previous value is zero", () => {
    expect(summarize([{ date: "a", value: 0 }, { date: "b", value: 3 }])?.changePct).toBeNull();
  });
});

describe("formatting", () => {
  it("shows arrow and sign, never color alone", () => {
    expect(formatChange(1.234)).toEqual({ text: "▲ +1.23%", dir: "up" });
    expect(formatChange(-0.4)).toEqual({ text: "▼ -0.40%", dir: "down" });
    expect(formatChange(0).dir).toBe("flat");
    expect(formatChange(null)).toEqual({ text: "-", dir: "flat" });
  });

  it("rounds large values to whole numbers and small to two decimals", () => {
    expect(formatValue(1234.567)).toBe("1,235");
    expect(formatValue(3.4)).toBe("3.40");
    expect(formatValue(-250000)).toBe("-250,000");
  });

  it("keeps one point per date", () => {
    expect(dedupeByDate([{ date: "a", value: 1 }, { date: "a", value: 2 }, { date: "b", value: 3 }])).toEqual([
      { date: "a", value: 2 },
      { date: "b", value: 3 },
    ]);
  });
});

describe("formatDelta", () => {
  it("shows contracts with arrow and sign", () => {
    expect(formatDelta(1234)).toEqual({ text: "▲ +1,234", dir: "up" });
    expect(formatDelta(-50)).toEqual({ text: "▼ -50", dir: "down" });
    expect(formatDelta(0)).toEqual({ text: "0", dir: "flat" });
    expect(formatDelta(null)).toEqual({ text: "-", dir: "flat" });
  });
});
