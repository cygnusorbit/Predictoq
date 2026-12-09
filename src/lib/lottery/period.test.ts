import { describe, expect, it } from "vitest";
import { defaultSearchPeriod, monthEnd, monthsBefore } from "@/lib/lottery/view";

describe("monthsBefore", () => {
  it("steps back whole months and keeps the day", () => {
    expect(monthsBefore("2026-12-06", 3)).toBe("2026-09-06");
    expect(monthsBefore("2026-01-15", 1)).toBe("2025-12-15");
  });
  it("cuts the day back when the earlier month is shorter", () => {
    expect(monthsBefore("2026-05-31", 3)).toBe("2026-02-28");
  });
});

describe("monthEnd", () => {
  it("returns the last day of the month", () => {
    expect(monthEnd("2026-12")).toBe("2026-12-31");
    expect(monthEnd("2024-02")).toBe("2024-02-29");
    expect(monthEnd("2026-02")).toBe("2026-02-28");
  });
});

describe("defaultSearchPeriod", () => {
  it("is the last ten years up to the newest draw", () => {
    expect(defaultSearchPeriod("2026-12-06")).toEqual({ from: "2016-12", to: "2026-12" });
  });
});
