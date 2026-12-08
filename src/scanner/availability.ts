import type { Point } from "@/scanner/types";

/** Adds whole days to a YYYY-MM-DD date (UTC, no time zone drift). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Points that were already public on the decision date, in date order. */
export function visible(points: Point[], lagDays: number, decisionDate: string): Point[] {
  return points.filter((p) => addDays(p.date, lagDays) <= decisionDate).sort((a, b) => a.date.localeCompare(b.date));
}
