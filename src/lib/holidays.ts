/**
 * US energy-market (NYMEX) holidays, worked out by rule so the list never runs out.
 * EIA publishes no spot price on these days, so they are not data gaps.
 *
 * Rules: New Year's Day (Sunday moves to Monday; Saturday has no weekday off), Martin Luther King Jr. Day,
 * Presidents' Day, Good Friday, Memorial Day, Juneteenth (from 2022), Independence Day, Labor Day,
 * Thanksgiving, Christmas. Juneteenth, Independence Day and Christmas move to Friday (Saturday) or Monday (Sunday).
 *
 * Not covered: one-off closures such as a national day of mourning. Those still show as a warn-only "gap"
 * flag, which is safe. Confirm each year against the CME Group holiday calendar when it is published.
 */

/** month is 0-based; day may overflow into the next month. */
function iso(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

function weekday(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month, day)).getUTCDay();
}

/** The n-th given weekday (0 = Sunday) of a month, n starting at 1. */
function nthWeekday(year: number, month: number, dow: number, n: number): string {
  const first = weekday(year, month, 1);
  return iso(year, month, 1 + ((dow - first + 7) % 7) + (n - 1) * 7);
}

function lastWeekday(year: number, month: number, dow: number): string {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lastDow = weekday(year, month, lastDay);
  return iso(year, month, lastDay - ((lastDow - dow + 7) % 7));
}

/** Saturday moves to Friday, Sunday moves to Monday. */
function observed(year: number, month: number, day: number): string {
  const dow = weekday(year, month, day);
  if (dow === 6) return iso(year, month, day - 1);
  if (dow === 0) return iso(year, month, day + 1);
  return iso(year, month, day);
}

/** Good Friday: two days before Western Easter (Gregorian computus). */
function goodFriday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(year, month, day - 2);
}

/** Market holidays for one calendar year, as sorted YYYY-MM-DD dates. */
export function usEnergyHolidays(year: number): string[] {
  const days: string[] = [];
  const newYear = weekday(year, 0, 1);
  if (newYear !== 6) days.push(newYear === 0 ? iso(year, 0, 2) : iso(year, 0, 1));
  days.push(nthWeekday(year, 0, 1, 3)); // Martin Luther King Jr. Day
  days.push(nthWeekday(year, 1, 1, 3)); // Presidents' Day
  days.push(goodFriday(year));
  days.push(lastWeekday(year, 4, 1)); // Memorial Day
  if (year >= 2022) days.push(observed(year, 5, 19)); // Juneteenth
  days.push(observed(year, 6, 4)); // Independence Day
  days.push(nthWeekday(year, 8, 1, 1)); // Labor Day
  days.push(nthWeekday(year, 10, 4, 4)); // Thanksgiving
  days.push(observed(year, 11, 25)); // Christmas
  return days.sort();
}

/** Holidays for every year from `from` to `to`, both included. */
export function usEnergyHolidaysRange(from: number, to: number): string[] {
  const days: string[] = [];
  for (let year = from; year <= to; year++) days.push(...usEnergyHolidays(year));
  return days;
}
