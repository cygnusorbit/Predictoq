import type { Point } from "@/scanner/types";

/** Test helper: n weekday dates starting at start (a weekday), as YYYY-MM-DD. */
export function weekdays(start: string, n: number): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  while (out.length < n) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Test helper: n weekly dates (7 days apart) starting at start. */
export function weeklyDates(start: string, n: number): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

export function series(dates: string[], fn: (i: number) => number): Point[] {
  return dates.map((date, i) => ({ date, value: fn(i) }));
}
