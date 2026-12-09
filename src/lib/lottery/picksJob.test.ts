import { describe, expect, it } from "vitest";
import { planPicksRun } from "@/lib/lottery/picksJob";

const base = { "lottery.picksSchedule": "daily", "lottery.picksDraws": "2", "lottery.picksSets": "3" };
const WED = new Date("2026-12-09T05:00:00Z"); // Wednesday, Singapore
const MON = new Date("2026-12-14T05:00:00Z"); // Monday, Singapore

describe("planPicksRun", () => {
  it("daily locks every day", () => {
    expect(planPicksRun(base, WED)).toMatchObject({ score: true, lock: true, draws: 2, sets: 3 });
  });
  it("weekly locks on Monday only but still scores", () => {
    const weekly = { ...base, "lottery.picksSchedule": "weekly" };
    expect(planPicksRun(weekly, WED)).toMatchObject({ score: true, lock: false });
    expect(planPicksRun(weekly, MON)).toMatchObject({ score: true, lock: true });
  });
  it("off does nothing", () => {
    expect(planPicksRun({ ...base, "lottery.picksSchedule": "off" }, MON)).toMatchObject({ score: false, lock: false });
  });
  it("uses the factory plan when settings are missing", () => {
    expect(planPicksRun({}, WED)).toMatchObject({ lock: true, draws: 2, sets: 3, schedule: "daily" });
  });
});
