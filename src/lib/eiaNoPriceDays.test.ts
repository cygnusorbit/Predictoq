import { describe, expect, it } from "vitest";
import { EIA_NO_PRICE_DAYS, SERIES_HOLIDAYS } from "@/lib/seriesConfig";
import { usEnergyHolidaysRange } from "@/lib/holidays";
import { isExpectedDay } from "@/lib/tradingCalendar";

describe("EIA no-price days", () => {
  const rule = new Set(usEnergyHolidaysRange(2022, 2035));

  for (const [code, days] of Object.entries(EIA_NO_PRICE_DAYS)) {
    it(`${code}: sorted, unique, real weekdays, not already an exchange holiday`, () => {
      expect([...days].sort()).toEqual(days);
      expect(new Set(days).size).toBe(days.length);
      for (const d of days) {
        const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
        expect(dow === 0 || dow === 6, `${d} is a weekend`).toBe(false);
        expect(rule.has(d), `${d} is already an exchange holiday`).toBe(false);
      }
    });

    it(`${code}: listed days are expected gaps, neighbouring weekdays still are not`, () => {
      for (const d of days) expect(isExpectedDay(code, d)).toBe(false);
      expect(isExpectedDay(code, "2026-12-08")).toBe(true);
      expect(isExpectedDay(code, "2025-10-14")).toBe(true);
    });
  }

  it("exchange holidays are still expected closures", () => {
    for (const d of rule) {
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (dow !== 0 && dow !== 6) expect(isExpectedDay("WTI_SPOT", d), d).toBe(false);
    }
  });

  it("only the two EIA daily spot series carry the lists", () => {
    expect(Object.keys(SERIES_HOLIDAYS).sort()).toEqual(["HENRY_HUB_SPOT", "WTI_SPOT"]);
  });
});
