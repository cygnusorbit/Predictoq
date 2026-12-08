import { SERIES_HOLIDAYS } from "@/lib/seriesConfig";

/** Weekdays are expected; weekends and listed holidays are not. Dates are YYYY-MM-DD. */
export function isExpectedDay(
  seriesCode: string,
  date: string,
  holidays: string[] = SERIES_HOLIDAYS[seriesCode] ?? [],
): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (day === 0 || day === 6) return false;
  return !holidays.includes(date);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
