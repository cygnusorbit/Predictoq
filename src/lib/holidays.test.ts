import { describe, expect, it } from "vitest";
import { usEnergyHolidays, usEnergyHolidaysRange } from "@/lib/holidays";
import { isExpectedDay } from "@/lib/tradingCalendar";

describe("usEnergyHolidays", () => {
  it("reproduces the 2026 list that was confirmed against EIA data", () => {
    expect(usEnergyHolidays(2026)).toEqual([
      "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25",
      "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
    ]);
  });

  it("2027: Saturday Juneteenth and Christmas move to Friday, Sunday July 4 to Monday", () => {
    expect(usEnergyHolidays(2027)).toEqual([
      "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31",
      "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
    ]);
  });

  it("2028: a Saturday New Year's Day gives no weekday off", () => {
    expect(usEnergyHolidays(2028)).toEqual([
      "2028-01-17", "2028-02-21", "2028-04-14", "2028-05-29",
      "2028-06-19", "2028-07-04", "2028-09-04", "2028-11-23", "2028-12-25",
    ]);
  });

  it("a Sunday New Year's Day moves to Monday", () => {
    expect(usEnergyHolidays(2023)[0]).toBe("2023-01-02");
  });

  it("has no Juneteenth before 2022", () => {
    expect(usEnergyHolidays(2021)).not.toContain("2021-06-18");
    expect(usEnergyHolidays(2022)).toContain("2022-06-20");
  });

  it("Good Friday is right for known years", () => {
    expect(usEnergyHolidays(2024)).toContain("2024-03-29");
    expect(usEnergyHolidays(2025)).toContain("2025-04-18");
  });

  it("range is sorted and has no duplicates", () => {
    const list = usEnergyHolidaysRange(2022, 2035);
    expect([...list].sort()).toEqual(list);
    expect(new Set(list).size).toBe(list.length);
  });

  it("the trading calendar treats these days as expected closures", () => {
    expect(isExpectedDay("WTI_SPOT", "2027-03-26")).toBe(false);
    expect(isExpectedDay("HENRY_HUB_SPOT", "2028-07-04")).toBe(false);
    expect(isExpectedDay("WTI_SPOT", "2027-03-25")).toBe(true);
  });
});
