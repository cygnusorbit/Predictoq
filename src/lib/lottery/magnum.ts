/**
 * Magnum 4D (Malaysia) draws, read from the operator's own results service (https://www.magnum4d.my).
 * Pure code: no database, no network. Bad data throws or is reported, never guessed.
 *
 * One raw record is one draw night. It holds three independent games, which are stored as three games:
 *   my_magnum_4d        4D Classic: 1st, 2nd, 3rd, 10 special, 10 consolation (every draw since 1985).
 *                       4D Jackpot, mgold and 4D Jackpot Gold are NOT separate draws: the operator's own page works them out
 *                       from the 1st, 2nd and 3rd prize numbers, so only their jackpot amounts are kept, in `details`.
 *   my_magnum_life      Magnum Life: 8 numbers and 2 bonus numbers, all from 1 to 36 (since Dec 2018).
 *   my_magnum_powerball Magnum Powerball: 2 numbers plus jackpot amounts (Dec 2016 to Jan 2018 only, then discontinued).
 */
import { LotteryDataError, parseMoney, type DrawInput, type MagnumGameCode, type PrizeResult } from "@/lib/lottery/normalize";
import { handCheckSample, type Check, type Gap } from "@/lib/lottery/verify";

export const MAGNUM_GAMES: MagnumGameCode[] = ["my_magnum_4d", "my_magnum_life", "my_magnum_powerball"];

export type MagnumRaw = Record<string, unknown>;

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const DAY_MS = 86_400_000;

function text(raw: MagnumRaw, field: string): string {
  const v = raw[field];
  if (v === undefined || v === null) return "";
  if (typeof v !== "string" && typeof v !== "number") throw new LotteryDataError(`${field}: unexpected type`);
  return String(v).trim();
}

/** "09/12/2026" -> "2026-12-09". Throws on anything that is not a real calendar date. */
export function parseMagnumDate(value: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!m) throw new LotteryDataError(`Unreadable date: "${value}"`);
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) throw new LotteryDataError(`Not a real date: "${value}"`);
  return iso;
}

const weekdayOf = (iso: string): string => WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]!;

function digits(raw: MagnumRaw, field: string, length: number, label: string): string {
  const v = text(raw, field);
  if (!new RegExp(`^\\d{${length}}$`).test(v)) throw new LotteryDataError(`${label}: ${field} must be ${length} digits, found "${v}"`);
  return v;
}

/** An amount that may be absent (empty text) on old draws. Present means a real money amount. */
function amount(raw: MagnumRaw, field: string, label: string): string | null {
  const v = text(raw, field);
  if (v === "") return null;
  try {
    return parseMoney(v);
  } catch {
    throw new LotteryDataError(`${label}: ${field} is not an amount: "${v}"`);
  }
}

/** A winner count or share, kept exactly as the operator publishes it ("0", "0.2250", "0.0037124152"). */
function winners(raw: MagnumRaw, field: string, label: string): string | null {
  const v = text(raw, field);
  if (v === "") return null;
  if (!/^\d+(\.\d+)?$/.test(v)) throw new LotteryDataError(`${label}: ${field} is not a number: "${v}"`);
  return v;
}

/** All of the fields in the group are filled, or none are. */
function allOrNone(raw: MagnumRaw, fields: string[], label: string, what: string): boolean {
  const filled = fields.filter((f) => text(raw, f) !== "").length;
  if (filled !== 0 && filled !== fields.length) throw new LotteryDataError(`${label}: ${what} is partly filled (${filled} of ${fields.length} fields)`);
  return filled === fields.length;
}

const result = (tier: string, position: number, value: string): PrizeResult => ({ tier, position, value, prizeAmount: null });

function common(raw: MagnumRaw): { key: string; date: string; day: string; label: string } {
  const key = text(raw, "DrawID");
  if (!/^S?\d{1,4}\/\d{2}$/.test(key)) throw new LotteryDataError(`Magnum: bad draw number "${key}"`); // S01/88 is a special draw
  const label = `Magnum ${key}`;
  const date = parseMagnumDate(text(raw, "DrawDate"));
  const day = text(raw, "DrawDay").toUpperCase();
  if (day !== weekdayOf(date)) throw new LotteryDataError(`${label}: draw day ${day || "(empty)"} does not match the date ${date} (${weekdayOf(date)})`);
  if (raw.Official === false) throw new LotteryDataError(`${label}: the operator marks this result as not official`);
  return { key, date, day, label };
}

function fourD(raw: MagnumRaw, c: ReturnType<typeof common>): DrawInput {
  const { label } = c;
  const results: PrizeResult[] = [
    result("first", 1, digits(raw, "FirstPrize", 4, label)),
    result("second", 1, digits(raw, "SecondPrize", 4, label)),
    result("third", 1, digits(raw, "ThirdPrize", 4, label)),
  ];
  for (let i = 1; i <= 10; i++) results.push(result("special", i, digits(raw, `Special${i}`, 4, label)));
  for (let i = 1; i <= 10; i++) results.push(result("consolation", i, digits(raw, `Console${i}`, 4, label)));

  const details: Record<string, unknown> = { day: c.day };
  if (allOrNone(raw, ["Jackpot1Amount", "Jackpot2Amount", "Jackpot1Winner", "Jackpot2Winner"], label, "4D Jackpot")) {
    details.jackpot = amount(raw, "Jackpot1Amount", label); // headline figure, read by the existing result pages
    details.jackpot1 = details.jackpot;
    details.jackpot2 = amount(raw, "Jackpot2Amount", label);
    details.jackpotWinners1 = winners(raw, "Jackpot1Winner", label);
    details.jackpotWinners2 = winners(raw, "Jackpot2Winner", label);
  }
  if (allOrNone(raw, ["mGold1Amount", "GoldJackpot1Amount", "GoldJackpot2Amount", "GoldJackpot1Winner", "GoldJackpot2Winner"], label, "mgold and 4D Jackpot Gold")) {
    details.mgold = amount(raw, "mGold1Amount", label);
    details.goldJackpot1 = amount(raw, "GoldJackpot1Amount", label);
    details.goldJackpot2 = amount(raw, "GoldJackpot2Amount", label);
    details.goldJackpotWinners1 = winners(raw, "GoldJackpot1Winner", label);
    details.goldJackpotWinners2 = winners(raw, "GoldJackpot2Winner", label);
  }
  return { gameCode: "my_magnum_4d", drawKey: c.key, drawDate: c.date, details, results };
}

const LIFE_MAIN = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `LifeNum${n}`);
const LIFE_BONUS = ["LifeBonusNum1", "LifeBonusNum2"];

function life(raw: MagnumRaw, c: ReturnType<typeof common>): DrawInput | null {
  const { label } = c;
  if (!allOrNone(raw, [...LIFE_MAIN, ...LIFE_BONUS, "LifeWinnerCnt1", "LifeWinnerCnt2"], label, "Magnum Life")) return null;
  const main = LIFE_MAIN.map((f) => digits(raw, f, 2, `${label} Life`));
  const bonus = LIFE_BONUS.map((f) => digits(raw, f, 2, `${label} Life`));
  const all = [...main, ...bonus];
  if (all.some((v) => Number(v) < 1 || Number(v) > 36)) throw new LotteryDataError(`${label}: Magnum Life numbers must be from 1 to 36`);
  if (new Set(all).size !== all.length) throw new LotteryDataError(`${label}: a Magnum Life number is repeated`);
  return {
    gameCode: "my_magnum_life",
    drawKey: c.key,
    drawDate: c.date,
    details: { day: c.day, winners1: winners(raw, "LifeWinnerCnt1", label), winners2: winners(raw, "LifeWinnerCnt2", label) },
    results: [...main.map((v, i) => result("main", i + 1, v)), ...bonus.map((v, i) => result("bonus", i + 1, v))],
  };
}

function powerball(raw: MagnumRaw, c: ReturnType<typeof common>): DrawInput | null {
  const { label } = c;
  const fields = ["Powerball1", "Powerball2", "PowerballJackpot1Amount", "PowerballJackpot2Amount", "PowerballJackpot1aWinner", "PowerballJackpot1bWinner", "PowerballJackpot1cWinner", "PowerballJackpot2Winner"];
  if (!allOrNone(raw, fields, label, "Magnum Powerball")) return null;
  const jackpot1 = amount(raw, "PowerballJackpot1Amount", label);
  return {
    gameCode: "my_magnum_powerball",
    drawKey: c.key,
    drawDate: c.date,
    details: {
      day: c.day,
      jackpot: jackpot1,
      jackpot1,
      jackpot2: amount(raw, "PowerballJackpot2Amount", label),
      winners1a: winners(raw, "PowerballJackpot1aWinner", label),
      winners1b: winners(raw, "PowerballJackpot1bWinner", label),
      winners1c: winners(raw, "PowerballJackpot1cWinner", label),
      winners2: winners(raw, "PowerballJackpot2Winner", label),
    },
    results: [result("ball", 1, digits(raw, "Powerball1", 2, `${label} Powerball`)), result("ball", 2, digits(raw, "Powerball2", 2, `${label} Powerball`))],
  };
}

/** One raw draw night -> its stored draws (always the 4D draw; Life and Powerball only on nights that have them). Throws on bad data. */
export function normalizeMagnum(raw: MagnumRaw): DrawInput[] {
  const c = common(raw);
  const out: DrawInput[] = [fourD(raw, c)];
  const l = life(raw, c);
  if (l) out.push(l);
  const p = powerball(raw, c);
  if (p) out.push(p);
  return out;
}

export type MagnumReport = { draws: DrawInput[]; errors: string[] };

/** Normalizes a whole file. A bad night is reported and skipped; the same night listed twice is reported. */
export function normalizeMagnumAll(rows: MagnumRaw[]): MagnumReport {
  const draws: DrawInput[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    try {
      const nights = normalizeMagnum(row);
      const key = nights[0]!.drawKey;
      if (seen.has(key)) throw new LotteryDataError(`Magnum ${key}: listed twice`);
      seen.add(key);
      draws.push(...nights);
    } catch (err) {
      const id = typeof row?.DrawID === "string" ? row.DrawID : "?";
      const msg = err instanceof Error ? err.message : "unknown error";
      errors.push(msg.includes(id) ? msg : `Magnum ${id}: ${msg}`);
    }
  }
  return { draws, errors };
}

// ---------------------------------------------------------------- verification

export type MagnumVDraw = { drawKey: string; drawDate: string; results: { tier: string; position: number; value: string }[] };
export type MagnumVerification = {
  code: MagnumGameCode;
  draws: number;
  from: string | null;
  to: string | null;
  checks: Check[];
  gaps: Gap[];
  /** Numbers missing inside a year before 2007 (a failure). */
  missingKeys: string[];
  /** Skipped or out-of-order draw numbers, for a person to look at (not a failure). */
  numberNotes: string[];
  handCheck: { drawKey: string; drawDate: string }[];
  source: string;
};

const SHAPE: Record<MagnumGameCode, Record<string, { count: number; digits: number }>> = {
  my_magnum_4d: {
    first: { count: 1, digits: 4 }, second: { count: 1, digits: 4 }, third: { count: 1, digits: 4 },
    special: { count: 10, digits: 4 }, consolation: { count: 10, digits: 4 },
  },
  my_magnum_life: { main: { count: 8, digits: 2 }, bonus: { count: 2, digits: 2 } },
  my_magnum_powerball: { ball: { count: 2, digits: 2 } },
};

const SOURCE = "Single official source (Magnum 4D results service). No second copy to compare.";
const daysBetween = (a: string, b: string): number => Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / DAY_MS);

/** "460/26" -> { n: 460, yy: "26", special: false }; "S01/88" is a special draw. */
const splitKey = (key: string): { n: number; yy: string; special: boolean } | null => {
  const m = /^(S?)(\d{1,4})\/(\d{2})$/.exec(key);
  return m ? { n: Number(m[2]), yy: m[3]!, special: m[1] === "S" } : null;
};

/** From this date the draw number is one running counter (1 to 999, then 1 again). Before it, each year counted from 1. */
const COUNTER_FROM = "2007-01-01";

/**
 * Checks stored or collected draws of one Magnum game. Magnum draws Wednesday, Saturday and Sunday, with some special draws,
 * so a gap longer than 8 days is listed for a person to look at (lockdowns, suspensions); it is not treated as an error.
 */
export function verifyMagnumGame(code: MagnumGameCode, input: MagnumVDraw[]): MagnumVerification {
  const draws = input
    .map((d) => ({ ...d, drawDate: d.drawDate.slice(0, 10) }))
    .sort((a, b) => (a.drawDate === b.drawDate ? a.drawKey.localeCompare(b.drawKey, undefined, { numeric: true }) : a.drawDate.localeCompare(b.drawDate)));
  const checks: Check[] = [];

  const problems: string[] = [];
  for (const d of draws) {
    for (const [tier, rule] of Object.entries(SHAPE[code])) {
      const rows = d.results.filter((r) => r.tier === tier);
      if (rows.length !== rule.count) problems.push(`${d.drawKey}: ${tier} has ${rows.length}, needs ${rule.count}`);
      else if (rows.some((r) => !new RegExp(`^\\d{${rule.digits}}$`).test(r.value))) problems.push(`${d.drawKey}: ${tier} has a number of the wrong length`);
    }
    if (code === "my_magnum_life") {
      const vals = d.results.map((r) => r.value);
      if (new Set(vals).size !== vals.length) problems.push(`${d.drawKey}: a Magnum Life number is repeated`);
      if (vals.some((v) => Number(v) < 1 || Number(v) > 36)) problems.push(`${d.drawKey}: a Magnum Life number is outside 1 to 36`);
    }
  }
  checks.push({ name: "Prize counts and digit lengths", ok: problems.length === 0, detail: problems.length === 0 ? `All ${draws.length} draws match the game's prize structure.` : `${problems.length} problem(s), first: ${problems.slice(0, 3).join("; ")}` });

  const keys = draws.map((d) => d.drawKey);
  const dupKeys = keys.length - new Set(keys).size;
  const dupDates = draws.length - new Set(draws.map((d) => d.drawDate)).size;
  checks.push({ name: "No draw stored twice", ok: dupKeys === 0 && dupDates === 0, detail: dupKeys === 0 && dupDates === 0 ? "Every draw number and every date is unique." : `${dupKeys} repeated draw number(s), ${dupDates} repeated date(s).` });

  // Draw numbers end in the year, as in 460/26, and that year must be the year of the draw date.
  // Before 2007 each year counted from 1 (numbers from 900 up, and S01, are extra draws); from 2007 one counter runs on from
  // year to year. A hole inside a pre-2007 year is a failure. Skipped or out-of-order numbers are only listed as notes: the
  // operator's own numbering has some (lockdown weeks, two draws swapped), and a person should look at each against the calendar.
  type Num = { key: string; date: string; n: number; extra: boolean };
  const nums: Num[] = [];
  const unreadable: string[] = [];
  const wrongYear: string[] = [];
  for (const d of draws) {
    const k = splitKey(d.drawKey);
    if (!k) { unreadable.push(d.drawKey); continue; }
    if (k.yy !== d.drawDate.slice(2, 4)) wrongYear.push(`${d.drawKey} on ${d.drawDate}`);
    nums.push({ key: d.drawKey, date: d.drawDate, n: k.n, extra: k.special || (d.drawDate < COUNTER_FROM && k.n >= 900) });
  }
  checks.push({ name: "Draw numbers are readable", ok: unreadable.length === 0, detail: unreadable.length === 0 ? "Every draw number reads as number/year." : `${unreadable.length} unreadable, first: ${unreadable.slice(0, 3).join(", ")}` });
  checks.push({ name: "Draw number year matches the draw date", ok: wrongYear.length === 0, detail: wrongYear.length === 0 ? "The year in every draw number is the year of its date." : `${wrongYear.length} differ, first: ${wrongYear.slice(0, 3).join("; ")}` });

  const missingKeys: string[] = [];
  const numberNotes: string[] = [];
  const byYear = new Map<string, Num[]>();
  for (const x of nums.filter((x) => x.date < COUNTER_FROM && !x.extra)) byYear.set(x.date.slice(0, 4), [...(byYear.get(x.date.slice(0, 4)) ?? []), x]);
  for (const [year, list] of byYear) {
    const have = new Set(list.map((x) => x.n));
    for (let n = 1; n <= Math.max(...have); n++) if (!have.has(n)) missingKeys.push(`${n}/${year.slice(2)}`);
    for (let i = 1; i < list.length; i++) {
      if (list[i]!.n <= list[i - 1]!.n) numberNotes.push(`out of order: ${list[i - 1]!.key} (${list[i - 1]!.date}) then ${list[i]!.key} (${list[i]!.date})`);
    }
  }
  checks.push({ name: "Draw numbers have no holes (before 2007)", ok: missingKeys.length === 0, detail: missingKeys.length === 0 ? `Every number from 1 up is present in each of the ${byYear.size} year(s) before 2007.` : `${missingKeys.length} number(s) missing, first: ${missingKeys.slice(0, 5).join(", ")}.` });

  const counter = nums.filter((x) => x.date >= COUNTER_FROM);
  for (let i = 1; i < counter.length; i++) {
    const a = counter[i - 1]!;
    const b = counter[i]!;
    if (b.n === (a.n === 999 ? 1 : a.n + 1)) continue;
    const ahead = (((b.n - a.n) % 999) + 999) % 999;
    numberNotes.push(ahead > 1 && ahead < 500 ? `skipped ${ahead - 1} number(s) between ${a.key} (${a.date}) and ${b.key} (${b.date})` : `out of order: ${a.key} (${a.date}) then ${b.key} (${b.date})`);
  }
  checks.push({ name: "Note: draw numbers skipped or out of order", ok: numberNotes.length === 0, detail: numberNotes.length === 0 ? "None." : `${numberNotes.length} listed below. Check each against the operator's calendar.` });

  const gaps: Gap[] = [];
  for (let i = 1; i < draws.length; i++) {
    const n = daysBetween(draws[i - 1]!.drawDate, draws[i]!.drawDate);
    if (n > 8) gaps.push({ from: draws[i - 1]!.drawDate, to: draws[i]!.drawDate, days: n });
  }
  checks.push({ name: "Draw dates follow the usual rhythm", ok: gaps.length === 0, detail: gaps.length === 0 ? "No unusual gaps." : `${gaps.length} unusual gap(s) listed below. These can be real (lockdown, suspension). Check each against the operator's calendar.` });

  return { code, draws: draws.length, from: draws[0]?.drawDate ?? null, to: draws[draws.length - 1]?.drawDate ?? null, checks, gaps, missingKeys, numberNotes, handCheck: handCheckSample(draws), source: SOURCE };
}

/** True when nothing failed that can only be a data error. Date gaps and number notes alone are not a failure. */
export const magnumPasses = (v: MagnumVerification): boolean => v.checks.filter((c) => !c.name.startsWith("Draw dates") && !c.name.startsWith("Note:")).every((c) => c.ok);

/** Groups normalized draws by game, ready for verifyMagnumGame. */
export function groupByGame(draws: DrawInput[]): Map<MagnumGameCode, MagnumVDraw[]> {
  const out = new Map<MagnumGameCode, MagnumVDraw[]>();
  for (const d of draws) {
    if (!MAGNUM_GAMES.includes(d.gameCode as MagnumGameCode)) continue;
    const code = d.gameCode as MagnumGameCode;
    out.set(code, [...(out.get(code) ?? []), { drawKey: d.drawKey, drawDate: d.drawDate, results: d.results }]);
  }
  return out;
}
