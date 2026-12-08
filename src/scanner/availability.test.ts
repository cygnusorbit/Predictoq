import { describe, it, expect } from "vitest";
import { addDays, visible } from "@/scanner/availability";
import type { Point } from "@/scanner/types";

const pts: Point[] = [
  { date: "2026-11-27", value: 1 },
  { date: "2026-12-04", value: 2 },
];

describe("availability", () => {
  it("a number is invisible before its release lag", () => {
    expect(visible(pts, 5, "2026-12-08").map((p) => p.date)).toEqual(["2026-11-27"]);
  });
  it("it is visible on the release day", () => {
    expect(visible(pts, 5, "2026-12-09").map((p) => p.date)).toEqual(["2026-11-27", "2026-12-04"]);
  });
  it("visible keeps date order", () => {
    const dates = visible(pts, 0, "2027-01-01").map((p) => p.date);
    expect(dates).toEqual([...dates].sort());
  });
  it("addDays crosses month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
